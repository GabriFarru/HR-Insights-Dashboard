from models import db, Setting

DEFAULTS = {
    'calendly_link': '',
    'onboarding_link': '',
    'feedback_form_link': '',
    'reminder_days': '7',
    'manager_email': '',
    'smtp_host': 'smtp.gmail.com',
    'smtp_port': '587',
    'smtp_user': '',
    'smtp_password': '',
    'email_from': '',
}


def init_default_settings():
    for key, value in DEFAULTS.items():
        existing = Setting.query.filter_by(key=key).first()
        if not existing:
            db.session.add(Setting(key=key, value=value))
    db.session.commit()


def get_setting(key, default=''):
    s = Setting.query.filter_by(key=key).first()
    return s.value if s else default


def set_setting(key, value):
    s = Setting.query.filter_by(key=key).first()
    if s:
        s.value = value
    else:
        db.session.add(Setting(key=key, value=value))
    db.session.commit()


def get_all_settings():
    rows = Setting.query.all()
    return {r.key: r.value for r in rows}
