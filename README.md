# 📦 StockFlow — Supply Chain & Inventory Tracker

A lightweight warehouse inventory management system built with Python Flask and HTML/CSS.
Data is stored in JSON files — no database required.

## 🚀 Setup & Run (VS Code)

### 1. Open the project in VS Code
```
File → Open Folder → supply-tracker/
```

### 2. Create a virtual environment (recommended)
```bash
python -m venv venv

# Activate — Windows:
venv\Scripts\activate

# Activate — Mac/Linux:
source venv/bin/activate
```

### 3. Install dependencies
```bash
pip install -r requirements.txt
```

### 4. Run the app
```bash
python app.py
```

### 5. Open in browser
```
http://localhost:5000
```

---

## 📁 Project Structure

```
supply-tracker/
├── app.py                  ← Flask backend (all API routes)
├── requirements.txt
├── data/
│   ├── inventory.json      ← Product stock data
│   ├── orders.json         ← Inbound / outbound orders
│   ├── suppliers.json      ← Supplier details
│   └── alerts.json         ← Auto-generated low-stock alerts
├── templates/
│   └── index.html          ← Main HTML shell
└── static/
    ├── css/style.css       ← All styles
    └── js/app.js           ← Frontend logic (fetch API + page rendering)
```

---

## ✨ Features

- **Dashboard** — Stats overview (total stock, value, low-stock count, pending orders)
- **Inventory** — Add, edit, delete products with search & category filter
- **Orders** — Track inbound (receiving) and outbound (dispatch) orders; auto-updates stock on delivery
- **Suppliers** — Manage supplier details
- **Alerts** — Auto-generated low-stock warnings, dismissible

---

## 🔧 Extending the Project

- **Add MySQL**: Replace `read_json`/`write_json` helpers in `app.py` with SQLAlchemy queries
- **Add authentication**: Use Flask-Login
- **Export CSV**: Add a `/api/inventory/export` route using Python's `csv` module
- **Deploy**: Use Gunicorn + Nginx on any Linux server
