import os
import sys
if hasattr(sys.stdout, 'reconfigure'):
    sys.stdout.reconfigure(encoding='utf-8', errors='replace')
import json
import uuid
import base64
import datetime
from flask import Flask, request, jsonify, render_template, send_from_directory
from flask_cors import CORS
from werkzeug.utils import secure_filename
from dotenv import load_dotenv
import google.generativeai as genai
from PIL import Image

load_dotenv()

app = Flask(__name__)
CORS(app)

# ─── Config ───────────────────────────────────────────────────────────────────
BASE_DIR = os.path.dirname(os.path.abspath(__file__))
app.config['UPLOAD_FOLDER'] = os.path.join(BASE_DIR, 'uploads')
app.config['MAX_CONTENT_LENGTH'] = 16 * 1024 * 1024  # 16 MB
ALLOWED_EXTENSIONS = {'png', 'jpg', 'jpeg', 'gif', 'webp'}
COMPLAINTS_FILE = os.path.join(BASE_DIR, 'complaints.json')

os.makedirs(app.config['UPLOAD_FOLDER'], exist_ok=True)

# ─── Gemini AI Setup ──────────────────────────────────────────────────────────
GEMINI_API_KEY = os.getenv('GEMINI_API_KEY', '').strip()
if GEMINI_API_KEY and GEMINI_API_KEY != 'your_gemini_api_key_here':
    genai.configure(api_key=GEMINI_API_KEY)
    model = genai.GenerativeModel('gemini-1.5-flash')
else:
    GEMINI_API_KEY = ''
    model = None

# ─── Data Helpers ─────────────────────────────────────────────────────────────
def load_complaints():
    if os.path.exists(COMPLAINTS_FILE):
        with open(COMPLAINTS_FILE, 'r') as f:
            return json.load(f)
    return []

def save_complaints(complaints):
    with open(COMPLAINTS_FILE, 'w') as f:
        json.dump(complaints, f, indent=2)

def allowed_file(filename):
    return '.' in filename and filename.rsplit('.', 1)[1].lower() in ALLOWED_EXTENSIONS

# ─── AI Analysis ──────────────────────────────────────────────────────────────
ISSUE_KEYWORDS = {
    'garbage': ['garbage', 'trash', 'waste', 'litter', 'dump', 'rubbish', 'refuse'],
    'pothole': ['pothole', 'hole', 'crater', 'road damage', 'pavement damage'],
    'broken streetlight': ['streetlight', 'street light', 'lamp', 'light pole', 'lighting'],
    'water leakage': ['water', 'leak', 'flood', 'puddle', 'pipe', 'sewage', 'drainage'],
    'damaged road': ['road', 'crack', 'asphalt', 'broken', 'damaged pavement'],
}

def analyze_image_with_ai(image_path):
    """Use Gemini Vision to analyze the image."""
    if not model:
        return mock_ai_response()
    
    try:
        img = Image.open(image_path)
        
        prompt = """Analyze this image of a civic/public area problem. 
        Identify EXACTLY what civic issue is present from these categories:
        - Garbage / Waste accumulation
        - Pothole / Road crater
        - Broken streetlight
        - Water leakage / Flooding
        - Damaged road / Cracked pavement
        - Other civic issue
        
        Respond in this EXACT JSON format (no markdown, pure JSON):
        {
          "problem_type": "exact category name",
          "severity": "Low|Medium|High|Critical",
          "description": "2-3 sentence description of the issue",
          "suggested_department": "department responsible",
          "estimated_resolution_days": number,
          "confidence": number between 0 and 100
        }"""
        
        response = model.generate_content([prompt, img])
        text = response.text.strip()
        
        # Clean up potential markdown code blocks
        if text.startswith('```'):
            text = text.split('```')[1]
            if text.startswith('json'):
                text = text[4:]
        text = text.strip()
        
        result = json.loads(text)
        return result
    except Exception as e:
        print(f"AI error: {e}")
        return mock_ai_response()

def mock_ai_response():
    """Fallback mock response when API key is not set."""
    import random
    issues = [
        {
            "problem_type": "Garbage accumulation",
            "severity": "High",
            "description": "Large amount of garbage and waste material found overflowing in a public area. This poses significant health hazards and requires immediate attention from the sanitation department.",
            "suggested_department": "Sanitation & Waste Management",
            "estimated_resolution_days": 2,
            "confidence": 87
        },
        {
            "problem_type": "Pothole",
            "severity": "Critical",
            "description": "Deep pothole detected on the road surface causing dangerous driving conditions. Immediate repair required to prevent vehicle damage and accidents.",
            "suggested_department": "Public Works & Roads",
            "estimated_resolution_days": 5,
            "confidence": 92
        },
        {
            "problem_type": "Water leakage",
            "severity": "Medium",
            "description": "Water leakage detected from underground pipes creating waterlogging on the street. This may lead to road damage and water wastage if not addressed promptly.",
            "suggested_department": "Water & Sewerage Board",
            "estimated_resolution_days": 3,
            "confidence": 78
        },
    ]
    return random.choice(issues)

# ─── Routes ───────────────────────────────────────────────────────────────────
@app.route('/')
def index():
    return render_template('index.html')

@app.route('/dashboard')
def dashboard():
    return render_template('dashboard.html')

@app.route('/uploads/<filename>')
def uploaded_file(filename):
    return send_from_directory(app.config['UPLOAD_FOLDER'], filename)

@app.route('/api/analyze', methods=['POST'])
def analyze():
    """Analyze uploaded image with AI."""
    if 'image' not in request.files:
        return jsonify({'error': 'No image provided'}), 400
    
    file = request.files['image']
    if file.filename == '':
        return jsonify({'error': 'No file selected'}), 400
    
    if not allowed_file(file.filename):
        return jsonify({'error': 'Invalid file type. Allowed: PNG, JPG, JPEG, GIF, WEBP'}), 400
    
    # Save file
    ext = file.filename.rsplit('.', 1)[1].lower()
    filename = f"{uuid.uuid4().hex}.{ext}"
    filepath = os.path.join(app.config['UPLOAD_FOLDER'], filename)
    file.save(filepath)
    
    # Analyze with AI
    analysis = analyze_image_with_ai(filepath)
    analysis['image_url'] = f'/uploads/{filename}'
    analysis['image_filename'] = filename
    
    return jsonify(analysis)

@app.route('/api/complaints', methods=['POST'])
def create_complaint():
    """Save a new complaint."""
    data = request.json
    complaints = load_complaints()
    
    complaint = {
        'id': str(uuid.uuid4())[:8].upper(),
        'problem_type': data.get('problem_type', 'Unknown'),
        'severity': data.get('severity', 'Medium'),
        'description': data.get('description', ''),
        'location': data.get('location', {}),
        'address': data.get('address', 'Location not provided'),
        'image_url': data.get('image_url', ''),
        'image_filename': data.get('image_filename', ''),
        'suggested_department': data.get('suggested_department', 'Civic Authority'),
        'estimated_resolution_days': data.get('estimated_resolution_days', 7),
        'confidence': data.get('confidence', 0),
        'reporter_name': data.get('reporter_name', 'Anonymous'),
        'reporter_phone': data.get('reporter_phone', ''),
        'status': 'Reported',
        'created_at': datetime.datetime.now().isoformat(),
        'updated_at': datetime.datetime.now().isoformat(),
        'history': [
            {'status': 'Reported', 'time': datetime.datetime.now().isoformat(), 'note': 'Complaint submitted by citizen'}
        ]
    }
    
    complaints.append(complaint)
    save_complaints(complaints)
    
    return jsonify({'success': True, 'complaint_id': complaint['id'], 'complaint': complaint})

@app.route('/api/complaints', methods=['GET'])
def get_complaints():
    """Get all complaints with optional status filter."""
    complaints = load_complaints()
    status_filter = request.args.get('status')
    if status_filter:
        complaints = [c for c in complaints if c['status'] == status_filter]
    
    # Sort by newest first
    complaints.sort(key=lambda x: x['created_at'], reverse=True)
    return jsonify(complaints)

@app.route('/api/complaints/<complaint_id>', methods=['GET'])
def get_complaint(complaint_id):
    """Get a single complaint."""
    complaints = load_complaints()
    complaint = next((c for c in complaints if c['id'] == complaint_id), None)
    if not complaint:
        return jsonify({'error': 'Complaint not found'}), 404
    return jsonify(complaint)

@app.route('/api/complaints/<complaint_id>/status', methods=['PUT'])
def update_status(complaint_id):
    """Update complaint status."""
    complaints = load_complaints()
    complaint = next((c for c in complaints if c['id'] == complaint_id), None)
    if not complaint:
        return jsonify({'error': 'Complaint not found'}), 404
    
    data = request.json
    new_status = data.get('status')
    note = data.get('note', f'Status updated to {new_status}')
    
    valid_statuses = ['Reported', 'Assigned', 'In Progress', 'Resolved']
    if new_status not in valid_statuses:
        return jsonify({'error': 'Invalid status'}), 400
    
    complaint['status'] = new_status
    complaint['updated_at'] = datetime.datetime.now().isoformat()
    complaint['history'].append({
        'status': new_status,
        'time': datetime.datetime.now().isoformat(),
        'note': note
    })
    
    save_complaints(complaints)
    return jsonify({'success': True, 'complaint': complaint})

@app.route('/api/stats', methods=['GET'])
def get_stats():
    """Get dashboard statistics."""
    complaints = load_complaints()
    stats = {
        'total': len(complaints),
        'reported': sum(1 for c in complaints if c['status'] == 'Reported'),
        'assigned': sum(1 for c in complaints if c['status'] == 'Assigned'),
        'in_progress': sum(1 for c in complaints if c['status'] == 'In Progress'),
        'resolved': sum(1 for c in complaints if c['status'] == 'Resolved'),
        'by_severity': {
            'Critical': sum(1 for c in complaints if c['severity'] == 'Critical'),
            'High': sum(1 for c in complaints if c['severity'] == 'High'),
            'Medium': sum(1 for c in complaints if c['severity'] == 'Medium'),
            'Low': sum(1 for c in complaints if c['severity'] == 'Low'),
        }
    }
    return jsonify(stats)

@app.route('/health', methods=['GET'])
def health():
    return jsonify({'status': 'ok'})

if __name__ == '__main__':
    port = int(os.environ.get('PORT', 5000))
    debug = os.environ.get('FLASK_DEBUG', 'false').lower() == 'true'
    print("AI Civic Problem Reporter")
    print("=" * 40)
    if not GEMINI_API_KEY:
        print("[!] No GEMINI_API_KEY found in .env -- using mock AI responses")
        print("    To enable real AI: edit .env and set GEMINI_API_KEY=your_key")
    else:
        print("[OK] Gemini AI configured!")
    print("=" * 40)
    print(f"Running at: http://localhost:{port}")
    app.run(debug=debug, host='0.0.0.0', port=port)
