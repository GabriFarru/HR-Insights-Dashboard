from flask_sqlalchemy import SQLAlchemy
from datetime import datetime

db = SQLAlchemy()

STATUS_LABELS = {
    'applicant': 'Applicant',
    'approved_for_interview': 'Approved for Interview',
    'hired': 'Hired',
    'active_volunteer': 'Active Volunteer',
    'alumni': 'Alumni',
}

STATUS_ORDER = ['applicant', 'approved_for_interview', 'hired', 'active_volunteer', 'alumni']

DEPT_COLORS = [
    '#3b82f6', '#22c55e', '#f59e0b', '#a855f7',
    '#ef4444', '#06b6d4', '#f97316', '#84cc16',
]


class Volunteer(db.Model):
    __tablename__ = 'volunteers'

    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String(200), nullable=False)
    email = db.Column(db.String(200), nullable=False)
    country = db.Column(db.String(100))
    languages = db.Column(db.String(500))
    application_text = db.Column(db.Text)
    interview_notes = db.Column(db.Text)
    status = db.Column(db.String(50), default='applicant')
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


class Setting(db.Model):
    __tablename__ = 'settings'

    id = db.Column(db.Integer, primary_key=True)
    key = db.Column(db.String(100), unique=True, nullable=False)
    value = db.Column(db.Text, default='')
