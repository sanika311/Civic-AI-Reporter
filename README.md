# 🏙️ CivicAI — AI-Powered Civic Problem Reporter

An AI-powered web application that lets citizens upload a photo of a local civic issue (garbage overflow, potholes, broken streetlights, water leakage, damaged roads), automatically detects the problem and severity using **Google Gemini Vision AI**, captures **GPS coordinates**, generates a **structured complaint**, and tracks resolution through an interactive **Kanban Dashboard** (`Reported → Assigned → In Progress → Resolved`).

---

## ✨ Features

- **📸 Smart Photo Upload**: Drag-and-drop or click to upload civic issue photos (`PNG`, `JPG`, `JPEG`, `WEBP`, `GIF`).
- **🤖 AI Problem Detection**: Automatically identifies the issue category, severity (`Low`, `Medium`, `High`, `Critical`), responsible municipal department, confidence score, and estimated resolution time.
- **📍 GPS + Reverse Geocoding**: Detects the citizen's live GPS location via the browser Geolocation API and converts coordinates to a readable street address using OpenStreetMap Nominatim.
- **📝 Structured Complaint Generator**: Pre-fills the complaint form from AI analysis with a live complaint preview card.
- **📊 Kanban Status Dashboard**: Track and filter complaints across 4 stages:
  - `Reported` → `Assigned` → `In Progress` → `Resolved`
- **🔄 Live Status Updates**: Click any complaint card to view its image, details, timeline history, and update its status.
- **⚡ Fallback Demo Mode**: Works smoothly even without a `GEMINI_API_KEY` using built-in mock AI responses.

---

## 🛠️ Tech Stack

- **Backend**: Python, Flask, Flask-CORS, Gunicorn
- **AI Vision**: Google Generative AI (`gemini-1.5-flash`) + Pillow
- **Frontend**: HTML5, Vanilla CSS3 (glassmorphism & dark UI), Vanilla JavaScript
- **Location**: Browser Geolocation API + OpenStreetMap Nominatim
- **Storage**: JSON file storage (`complaints.json`) + local `uploads/`

---

## 📁 Project Structure

```text
civic-ai-reporter/
├── app.py                  # Flask backend, AI analysis & REST APIs
├── requirements.txt        # Python dependencies (includes gunicorn)
├── Procfile                # Process command for Render / PaaS
├── render.yaml             # Render Blueprint configuration
├── .env.example            # Environment variable template
├── .gitignore              # Files excluded from Git
├── README.md               # Project documentation
├── uploads/
│   └── .gitkeep            # Keeps uploads directory in repository
├── static/
│   ├── css/
│   │   └── style.css       # Dark theme, animations & Kanban styles
│   ├── images/
│   │   └── hero.png        # Generated hero asset
│   └── js/
│       ├── main.js         # Upload, GPS & AI complaint form logic
│       └── dashboard.js    # Dashboard stats, Kanban & modal logic
└── templates/
    ├── index.html          # Citizen issue reporting page
    └── dashboard.html      # Complaint tracking dashboard
```

---

## 🚀 Run Locally

1. **Clone the repository**
   ```bash
   git clone https://github.com/<your-username>/civic-ai-reporter.git
   cd civic-ai-reporter
   ```

2. **Install dependencies**
   ```bash
   pip install -r requirements.txt
   ```

3. **Configure environment variables** *(optional)*
   Create a `.env` file from `.env.example`:
   ```bash
   cp .env.example .env
   ```
   Add your free Gemini API key from [Google AI Studio](https://aistudio.google.com/):
   ```env
   GEMINI_API_KEY=your_actual_gemini_api_key
   ```
   *(If omitted, the app runs in Mock AI demo mode.)*

4. **Run the Flask server**
   ```bash
   python app.py
   ```
   Open **http://localhost:5000** in your browser.

---

## ☁️ Deploy on Render (Free)

1. Push this project to a **GitHub** repository.
2. Go to [Render](https://render.com/) and sign in with GitHub.
3. Click **New +** → **Web Service** (or **Blueprint** to auto-read `render.yaml`).
4. Connect your GitHub repository and use these settings:
   - **Runtime**: `Python 3`
   - **Build Command**: `pip install -r requirements.txt`
   - **Start Command**: `gunicorn app:app --bind 0.0.0.0:$PORT`
5. Under **Environment Variables**, add:
   - `GEMINI_API_KEY` = *(your Gemini API key, optional)*
6. Click **Create Web Service** and wait ~2 minutes for Render to give you a live `https://...onrender.com` link!

> **Note on Render Free Tier Storage**: Render's free tier uses an ephemeral filesystem, so uploaded images and `complaints.json` reset when the service sleeps/redeploys. For permanent persistence, connect a database (e.g., PostgreSQL / SQLite disk) and cloud object storage (e.g., Cloudinary / S3).

---

## 🔌 API Endpoints

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/` | Citizen upload & reporting page |
| `GET` | `/dashboard` | Kanban complaint tracking dashboard |
| `POST` | `/api/analyze` | Upload image & get AI problem detection JSON |
| `POST` | `/api/complaints` | Create a new structured complaint |
| `GET` | `/api/complaints` | List all complaints (optional `?status=`) |
| `GET` | `/api/complaints/<id>` | Get single complaint details & history |
| `PUT` | `/api/complaints/<id>/status` | Update complaint status |
| `GET` | `/api/stats` | Get total & per-status complaint counts |
| `GET` | `/health` | Health check endpoint |
