from flask_sqlalchemy import SQLAlchemy
from datetime import datetime
import secrets

db = SQLAlchemy()

STATUS_LABELS = {
    'applicant': 'Applicant',
    'approved_for_interview': 'Approved for Interview',
    'hired': 'Hired',
    'in_house': 'In House',
    'active_volunteer': 'Active',
    'alumni': 'Alumni',
}

STATUS_ORDER = [
    'applicant', 'approved_for_interview', 'hired',
    'in_house', 'active_volunteer', 'alumni',
]

PASTEL_PALETTE = [
    {'bg': '#b2f5ea', 'text': '#1d4044'},
    {'bg': '#e9d8fd', 'text': '#3b2367'},
    {'bg': '#fdd0c0', 'text': '#7b2d0e'},
    {'bg': '#fce0ef', 'text': '#7a1c47'},
    {'bg': '#bee3f8', 'text': '#1a3a5e'},
    {'bg': '#fefcbf', 'text': '#6b4e0a'},
    {'bg': '#c6f6d5', 'text': '#1c4e31'},
    {'bg': '#fed7e2', 'text': '#6e2038'},
    {'bg': '#e2e8f0', 'text': '#2d3748'},
]


class Hostel(db.Model):
    __tablename__ = 'hostels'

    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String(200), nullable=False, unique=True)
    created_at = db.Column(db.DateTime, default=datetime.utcnow)

    volunteers = db.relationship('Volunteer', backref='hostel', lazy=True)
    employees = db.relationship('Employee', backref='hostel', lazy=True)


class Volunteer(db.Model):
    __tablename__ = 'volunteers'

    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String(200), nullable=False)
    email = db.Column(db.String(200), nullable=False)
    phone = db.Column(db.String(50))
    country = db.Column(db.String(100))
    languages = db.Column(db.String(500))
    application_text = db.Column(db.Text)
    interview_notes = db.Column(db.Text)
    status = db.Column(db.String(50), default='applicant')
    hostel_id = db.Column(db.Integer, db.ForeignKey('hostels.id'), nullable=True)
    no_show = db.Column(db.Boolean, default=False)
    start_date = db.Column(db.Date)
    end_date = db.Column(db.Date)
    role = db.Column(db.String(200))
    department = db.Column(db.String(200))
    created_at = db.Column(db.DateTime, default=datetime.utcnow)

    promotions = db.relationship(
        'PromotionHistory', backref='volunteer', lazy=True,
        order_by='PromotionHistory.date.desc()'
    )
    reminders = db.relationship('ReminderLog', backref='volunteer', lazy=True)

    def status_label(self):
        return STATUS_LABELS.get(self.status, self.status)

    def days_until_end(self):
        if not self.end_date:
            return None
        return (self.end_date - datetime.utcnow().date()).days

    def color(self, index):
        return PASTEL_PALETTE[index % len(PASTEL_PALETTE)]


class PromotionHistory(db.Model):
    __tablename__ = 'promotion_history'

    id = db.Column(db.Integer, primary_key=True)
    volunteer_id = db.Column(db.Integer, db.ForeignKey('volunteers.id'), nullable=False)
    old_role = db.Column(db.String(200))
    new_role = db.Column(db.String(200))
    date = db.Column(db.Date, default=lambda: datetime.utcnow().date())
    notes = db.Column(db.Text)
    created_at = db.Column(db.DateTime, default=datetime.utcnow)


class ReminderLog(db.Model):
    __tablename__ = 'reminder_log'

    id = db.Column(db.Integer, primary_key=True)
    volunteer_id = db.Column(db.Integer, db.ForeignKey('volunteers.id'), nullable=False)
    sent_at = db.Column(db.DateTime, default=datetime.utcnow)
    reminder_type = db.Column(db.String(50))
    token = db.Column(db.String(64), unique=True, nullable=True)

    @staticmethod
    def generate_token():
        return secrets.token_urlsafe(32)


class Employee(db.Model):
    __tablename__ = 'employees'

    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String(200), nullable=False)
    email = db.Column(db.String(200))
    phone = db.Column(db.String(50))
    country = db.Column(db.String(100))
    languages = db.Column(db.String(500))
    hostel_id = db.Column(db.Integer, db.ForeignKey('hostels.id'), nullable=True)
    role = db.Column(db.String(200))
    start_date = db.Column(db.Date)
    end_date = db.Column(db.Date)
    status = db.Column(db.String(50), default='active')
    notes = db.Column(db.Text)
    created_from_volunteer_id = db.Column(db.Integer, db.ForeignKey('volunteers.id'), nullable=True)
    created_at = db.Column(db.DateTime, default=datetime.utcnow)


class Setting(db.Model):
    __tablename__ = 'settings'

    id = db.Column(db.Integer, primary_key=True)
    key = db.Column(db.String(100), unique=True, nullable=False)
    value = db.Column(db.Text, default='')
