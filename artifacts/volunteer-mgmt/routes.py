import os
from datetime import datetime, date
from functools import wraps
from flask import (
    Blueprint, render_template, request, redirect, url_for,
    session, flash, jsonify
)
from models import db, Volunteer, PromotionHistory, ReminderLog, STATUS_LABELS, STATUS_ORDER, DEPT_COLORS
from settings_helper import get_all_settings, get_setting, set_setting

bp = Blueprint('main', __name__, url_prefix='/volunteer-mgmt')

ADMIN_USER = os.environ.get('ADMIN_USERNAME', 'admin')
ADMIN_PASS = os.environ.get('ADMIN_PASSWORD', 'admin123')


def login_required(f):
    @wraps(f)
    def decorated(*args, **kwargs):
        if not session.get('logged_in'):
            return redirect(url_for('main.login', next=request.url))
        return f(*args, **kwargs)
    return decorated


@bp.route('/')
@bp.route('')
def index():
    if session.get('logged_in'):
        return redirect(url_for('main.dashboard'))
    return redirect(url_for('main.login'))


@bp.route('/login', methods=['GET', 'POST'])
def login():
    if request.method == 'POST':
        username = request.form.get('username', '').strip()
        password = request.form.get('password', '')
        if username == ADMIN_USER and password == ADMIN_PASS:
            session['logged_in'] = True
            next_url = request.args.get('next') or url_for('main.dashboard')
            return redirect(next_url)
        flash('Invalid username or password.', 'danger')
    return render_template('login.html')


@bp.route('/logout')
def logout():
    session.clear()
    return redirect(url_for('main.login'))


@bp.route('/dashboard')
@login_required
def dashboard():
    today = date.today()
    total_active = Volunteer.query.filter_by(status='active_volunteer').count()
    ending_this_month = Volunteer.query.filter(
        Volunteer.status == 'active_volunteer',
        Volunteer.end_date != None,
        Volunteer.end_date >= today,
        Volunteer.end_date <= date(today.year, today.month,
                                    _last_day(today.year, today.month)),
    ).count()
    open_applicants = Volunteer.query.filter_by(status='applicant').count()
    recent = Volunteer.query.order_by(Volunteer.created_at.desc()).limit(8).all()

    ending_soon = Volunteer.query.filter(
        Volunteer.status == 'active_volunteer',
        Volunteer.end_date != None,
        Volunteer.end_date >= today,
    ).order_by(Volunteer.end_date).limit(5).all()

    return render_template(
        'dashboard.html',
        total_active=total_active,
        ending_this_month=ending_this_month,
        open_applicants=open_applicants,
        recent=recent,
        ending_soon=ending_soon,
        today=today,
    )


def _last_day(year, month):
    import calendar
    return calendar.monthrange(year, month)[1]


# ─── Volunteers list ──────────────────────────────────────────────────────────

@bp.route('/volunteers')
@login_required
def volunteer_list():
    status_filter = request.args.get('status', '')
    dept_filter = request.args.get('department', '')
    search = request.args.get('q', '')

    query = Volunteer.query
    if status_filter:
        query = query.filter_by(status=status_filter)
    if dept_filter:
        query = query.filter_by(department=dept_filter)
    if search:
        like = f'%{search}%'
        query = query.filter(
            db.or_(Volunteer.name.ilike(like), Volunteer.email.ilike(like),
                   Volunteer.role.ilike(like))
        )
    volunteers = query.order_by(Volunteer.created_at.desc()).all()
    departments = [r[0] for r in db.session.query(Volunteer.department).distinct() if r[0]]
    return render_template(
        'volunteers/list.html',
        volunteers=volunteers,
        departments=departments,
        status_filter=status_filter,
        dept_filter=dept_filter,
        search=search,
        status_labels=STATUS_LABELS,
    )


# ─── Create volunteer ─────────────────────────────────────────────────────────

@bp.route('/volunteers/new', methods=['GET', 'POST'])
@login_required
def volunteer_new():
    if request.method == 'POST':
        v = Volunteer(
            name=request.form.get('name', '').strip(),
            email=request.form.get('email', '').strip(),
            country=request.form.get('country', '').strip(),
            languages=request.form.get('languages', '').strip(),
            application_text=request.form.get('application_text', '').strip(),
            interview_notes=request.form.get('interview_notes', '').strip(),
            status=request.form.get('status', 'applicant'),
            role=request.form.get('role', '').strip(),
            department=request.form.get('department', '').strip(),
        )
        sd = request.form.get('start_date')
        ed = request.form.get('end_date')
        if sd:
            v.start_date = datetime.strptime(sd, '%Y-%m-%d').date()
        if ed:
            v.end_date = datetime.strptime(ed, '%Y-%m-%d').date()

        db.session.add(v)
        db.session.commit()
        flash(f'{v.name} added successfully.', 'success')
        return redirect(url_for('main.volunteer_detail', vid=v.id))

    return render_template('volunteers/form.html', volunteer=None, status_labels=STATUS_LABELS)


# ─── Volunteer detail ─────────────────────────────────────────────────────────

@bp.route('/volunteers/<int:vid>')
@login_required
def volunteer_detail(vid):
    v = Volunteer.query.get_or_404(vid)
    return render_template(
        'volunteers/detail.html',
        volunteer=v,
        status_labels=STATUS_LABELS,
        status_order=STATUS_ORDER,
        today=date.today(),
    )


# ─── Edit volunteer ───────────────────────────────────────────────────────────

@bp.route('/volunteers/<int:vid>/edit', methods=['GET', 'POST'])
@login_required
def volunteer_edit(vid):
    v = Volunteer.query.get_or_404(vid)
    if request.method == 'POST':
        v.name = request.form.get('name', '').strip()
        v.email = request.form.get('email', '').strip()
        v.country = request.form.get('country', '').strip()
        v.languages = request.form.get('languages', '').strip()
        v.application_text = request.form.get('application_text', '').strip()
        v.interview_notes = request.form.get('interview_notes', '').strip()
        v.role = request.form.get('role', '').strip()
        v.department = request.form.get('department', '').strip()
        sd = request.form.get('start_date')
        ed = request.form.get('end_date')
        v.start_date = datetime.strptime(sd, '%Y-%m-%d').date() if sd else None
        v.end_date = datetime.strptime(ed, '%Y-%m-%d').date() if ed else None

        db.session.commit()
        flash('Profile updated.', 'success')
        return redirect(url_for('main.volunteer_detail', vid=v.id))

    return render_template('volunteers/form.html', volunteer=v, status_labels=STATUS_LABELS)


# ─── Delete volunteer ─────────────────────────────────────────────────────────

@bp.route('/volunteers/<int:vid>/delete', methods=['POST'])
@login_required
def volunteer_delete(vid):
    v = Volunteer.query.get_or_404(vid)
    name = v.name
    PromotionHistory.query.filter_by(volunteer_id=vid).delete()
    ReminderLog.query.filter_by(volunteer_id=vid).delete()
    db.session.delete(v)
    db.session.commit()
    flash(f'{name} has been deleted.', 'info')
    return redirect(url_for('main.volunteer_list'))


# ─── Status change ────────────────────────────────────────────────────────────

@bp.route('/volunteers/<int:vid>/status', methods=['POST'])
@login_required
def volunteer_status(vid):
    v = Volunteer.query.get_or_404(vid)
    new_status = request.form.get('status', '').strip()
    if new_status not in STATUS_LABELS:
        flash('Invalid status.', 'danger')
        return redirect(url_for('main.volunteer_detail', vid=vid))

    old_status = v.status
    v.status = new_status
    db.session.commit()

    settings = get_all_settings()
    email_sent = False
    email_msg = ''

    if new_status == 'approved_for_interview' and old_status != 'approved_for_interview':
        from email_utils import send_interview_approval_email
        ok = send_interview_approval_email(v, settings)
        email_sent = True
        email_msg = 'Interview invitation email sent.' if ok else 'Status updated (email failed — check SMTP settings).'

    elif new_status == 'hired' and old_status != 'hired':
        from email_utils import send_hired_email
        ok = send_hired_email(v, settings)
        email_sent = True
        email_msg = 'Welcome email sent.' if ok else 'Status updated (email failed — check SMTP settings).'

    if email_sent:
        flash(f'Status changed to "{STATUS_LABELS[new_status]}". {email_msg}', 'success' if 'sent' in email_msg else 'warning')
    else:
        flash(f'Status changed to "{STATUS_LABELS[new_status]}".', 'success')

    return redirect(url_for('main.volunteer_detail', vid=vid))


# ─── Promotion ────────────────────────────────────────────────────────────────

@bp.route('/volunteers/<int:vid>/promote', methods=['POST'])
@login_required
def volunteer_promote(vid):
    v = Volunteer.query.get_or_404(vid)
    new_role = request.form.get('new_role', '').strip()
    promo_date_str = request.form.get('promo_date', '')
    notes = request.form.get('promo_notes', '').strip()

    if not new_role:
        flash('New role is required.', 'danger')
        return redirect(url_for('main.volunteer_detail', vid=vid))

    promo_date = datetime.strptime(promo_date_str, '%Y-%m-%d').date() if promo_date_str else date.today()
    p = PromotionHistory(
        volunteer_id=vid,
        old_role=v.role,
        new_role=new_role,
        date=promo_date,
        notes=notes,
    )
    v.role = new_role
    db.session.add(p)
    db.session.commit()
    flash(f'Promotion recorded: {new_role}.', 'success')
    return redirect(url_for('main.volunteer_detail', vid=vid))


# ─── Timeline ─────────────────────────────────────────────────────────────────

@bp.route('/timeline')
@login_required
def timeline():
    volunteers = Volunteer.query.filter(
        Volunteer.status.in_(['active_volunteer', 'hired']),
        Volunteer.start_date != None,
        Volunteer.end_date != None,
    ).order_by(Volunteer.start_date).all()

    today = date.today()
    dept_list = sorted(set(v.department or 'Unassigned' for v in volunteers))
    dept_color_map = {d: DEPT_COLORS[i % len(DEPT_COLORS)] for i, d in enumerate(dept_list)}

    return render_template(
        'timeline.html',
        volunteers=volunteers,
        today=today,
        dept_color_map=dept_color_map,
    )


# ─── Settings ─────────────────────────────────────────────────────────────────

@bp.route('/settings', methods=['GET', 'POST'])
@login_required
def settings():
    if request.method == 'POST':
        keys = [
            'calendly_link', 'onboarding_link', 'feedback_form_link',
            'reminder_days', 'manager_email', 'smtp_host', 'smtp_port',
            'smtp_user', 'smtp_password', 'email_from',
        ]
        for key in keys:
            val = request.form.get(key, '').strip()
            set_setting(key, val)
        flash('Settings saved.', 'success')
        return redirect(url_for('main.settings'))

    current = get_all_settings()
    return render_template('settings.html', settings=current)


# ─── Test reminder (manual trigger) ──────────────────────────────────────────

@bp.route('/api/trigger-reminders', methods=['POST'])
@login_required
def trigger_reminders():
    from scheduler import check_end_of_experience_reminders
    import flask
    check_end_of_experience_reminders(flask.current_app._get_current_object())
    flash('Reminder check triggered manually.', 'info')
    return redirect(url_for('main.settings'))
