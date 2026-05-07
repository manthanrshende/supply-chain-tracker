from flask import Flask, jsonify, request, render_template
import json
import os
import uuid
from datetime import datetime

app = Flask(__name__)

DATA_DIR = os.path.join(os.path.dirname(__file__), 'data')

# ── Helpers ────────────────────────────────────────────────────────────────

def read_json(filename):
    path = os.path.join(DATA_DIR, filename)
    with open(path, 'r') as f:
        return json.load(f)

def write_json(filename, data):
    path = os.path.join(DATA_DIR, filename)
    with open(path, 'w') as f:
        json.dump(data, f, indent=2)

def generate_id(prefix):
    return f"{prefix}{str(uuid.uuid4())[:6].upper()}"

def check_and_create_alerts():
    inventory = read_json('inventory.json')
    alerts = read_json('alerts.json')
    existing_ids = {a['product_id'] for a in alerts if a['status'] == 'active'}
    
    for item in inventory:
        if item['quantity'] <= item['reorder_level'] and item['id'] not in existing_ids:
            alerts.append({
                "id": generate_id("ALT"),
                "product_id": item['id'],
                "product_name": item['name'],
                "message": f"Low stock: {item['quantity']} {item['unit']} remaining (reorder at {item['reorder_level']})",
                "severity": "critical" if item['quantity'] == 0 else "warning",
                "status": "active",
                "created_at": datetime.now().strftime('%Y-%m-%d %H:%M')
            })
    write_json('alerts.json', alerts)

# ── Page Routes ────────────────────────────────────────────────────────────

@app.route('/')
def dashboard():
    return render_template('index.html', page='dashboard')

@app.route('/inventory')
def inventory_page():
    return render_template('index.html', page='inventory')

@app.route('/orders')
def orders_page():
    return render_template('index.html', page='orders')

@app.route('/suppliers')
def suppliers_page():
    return render_template('index.html', page='suppliers')

@app.route('/alerts')
def alerts_page():
    return render_template('index.html', page='alerts')

# ── API: Stats ─────────────────────────────────────────────────────────────

@app.route('/api/stats')
def get_stats():
    inventory = read_json('inventory.json')
    orders = read_json('orders.json')
    check_and_create_alerts()
    alerts = read_json('alerts.json')

    total_items = len(inventory)
    total_stock = sum(i['quantity'] for i in inventory)
    low_stock = [i for i in inventory if i['quantity'] <= i['reorder_level']]
    active_alerts = [a for a in alerts if a['status'] == 'active']
    pending_orders = [o for o in orders if o['status'] == 'pending']
    total_value = sum(i['quantity'] * i['price'] for i in inventory)

    categories = {}
    for item in inventory:
        cat = item['category']
        categories[cat] = categories.get(cat, 0) + item['quantity']

    return jsonify({
        "total_items": total_items,
        "total_stock": total_stock,
        "low_stock_count": len(low_stock),
        "active_alerts": len(active_alerts),
        "pending_orders": len(pending_orders),
        "total_value": round(total_value, 2),
        "categories": categories,
        "low_stock_items": low_stock[:5]
    })

# ── API: Inventory ─────────────────────────────────────────────────────────

@app.route('/api/inventory', methods=['GET'])
def get_inventory():
    inventory = read_json('inventory.json')
    search = request.args.get('search', '').lower()
    category = request.args.get('category', '')
    if search:
        inventory = [i for i in inventory if search in i['name'].lower() or search in i['id'].lower()]
    if category:
        inventory = [i for i in inventory if i['category'] == category]
    return jsonify(inventory)

@app.route('/api/inventory', methods=['POST'])
def add_inventory():
    inventory = read_json('inventory.json')
    data = request.json
    data['id'] = generate_id('P')
    inventory.append(data)
    write_json('inventory.json', inventory)
    check_and_create_alerts()
    return jsonify({"success": True, "item": data}), 201

@app.route('/api/inventory/<item_id>', methods=['PUT'])
def update_inventory(item_id):
    inventory = read_json('inventory.json')
    for i, item in enumerate(inventory):
        if item['id'] == item_id:
            inventory[i].update(request.json)
            write_json('inventory.json', inventory)
            check_and_create_alerts()
            return jsonify({"success": True, "item": inventory[i]})
    return jsonify({"error": "Item not found"}), 404

@app.route('/api/inventory/<item_id>', methods=['DELETE'])
def delete_inventory(item_id):
    inventory = read_json('inventory.json')
    inventory = [i for i in inventory if i['id'] != item_id]
    write_json('inventory.json', inventory)
    return jsonify({"success": True})

# ── API: Orders ────────────────────────────────────────────────────────────

@app.route('/api/orders', methods=['GET'])
def get_orders():
    orders = read_json('orders.json')
    return jsonify(orders)

@app.route('/api/orders', methods=['POST'])
def add_order():
    orders = read_json('orders.json')
    inventory = read_json('inventory.json')
    data = request.json
    data['id'] = generate_id('ORD')
    data['date'] = datetime.now().strftime('%Y-%m-%d')
    orders.append(data)
    write_json('orders.json', orders)

    # Auto-update inventory on delivery
    if data.get('status') == 'delivered' and data.get('type') == 'inbound':
        for item in inventory:
            if item['id'] == data['product_id']:
                item['quantity'] += int(data['quantity'])
                break
        write_json('inventory.json', inventory)

    return jsonify({"success": True, "order": data}), 201

@app.route('/api/orders/<order_id>', methods=['PUT'])
def update_order(order_id):
    orders = read_json('orders.json')
    inventory = read_json('inventory.json')
    for i, order in enumerate(orders):
        if order['id'] == order_id:
            old_status = order['status']
            orders[i].update(request.json)
            new_status = orders[i]['status']
            write_json('orders.json', orders)

            # Update inventory when status changes to delivered/dispatched
            if old_status != new_status:
                if new_status == 'delivered' and orders[i]['type'] == 'inbound':
                    for item in inventory:
                        if item['id'] == orders[i]['product_id']:
                            item['quantity'] += int(orders[i]['quantity'])
                            break
                    write_json('inventory.json', inventory)
                elif new_status == 'dispatched' and orders[i]['type'] == 'outbound':
                    for item in inventory:
                        if item['id'] == orders[i]['product_id']:
                            item['quantity'] = max(0, item['quantity'] - int(orders[i]['quantity']))
                            break
                    write_json('inventory.json', inventory)

            check_and_create_alerts()
            return jsonify({"success": True})
    return jsonify({"error": "Order not found"}), 404

# ── API: Suppliers ─────────────────────────────────────────────────────────

@app.route('/api/suppliers', methods=['GET'])
def get_suppliers():
    return jsonify(read_json('suppliers.json'))

@app.route('/api/suppliers', methods=['POST'])
def add_supplier():
    suppliers = read_json('suppliers.json')
    data = request.json
    data['id'] = generate_id('S')
    suppliers.append(data)
    write_json('suppliers.json', suppliers)
    return jsonify({"success": True, "supplier": data}), 201

# ── API: Alerts ────────────────────────────────────────────────────────────

@app.route('/api/alerts', methods=['GET'])
def get_alerts():
    check_and_create_alerts()
    alerts = read_json('alerts.json')
    return jsonify([a for a in alerts if a['status'] == 'active'])

@app.route('/api/alerts/<alert_id>/dismiss', methods=['PUT'])
def dismiss_alert(alert_id):
    alerts = read_json('alerts.json')
    for alert in alerts:
        if alert['id'] == alert_id:
            alert['status'] = 'dismissed'
            break
    write_json('alerts.json', alerts)
    return jsonify({"success": True})

if __name__ == '__main__':
    app.run(host='0.0.0.0', port=5000)
