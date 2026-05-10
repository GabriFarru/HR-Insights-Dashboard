import os
from datetime import datetime, date
from functools import wraps
from flask import (
    Blueprint, render_template, request, redirect, url_for,
    session, flash, jsonify
)
from models import (
    db, Volunteer, PromotionHistory, ReminderLog, Employee, Hostel,
    STATUS_LABELS, STATUS_ORDER, PASTEL_PALETTE
)
from settings_helper import get_all_settings, get_setting, set_setting

bp = Blueprint('main', __name__, url_prefix='/volunteer-mgmt')

ADMIN_USER = os.environ.get('ADMIN_USERNAME', 'admin')
ADMIN_PASS = os.environ.get('ADMIN_PASSWORD', 'admin123')


def login_required(f):
    @wraps(f)
    def decorated(*args, **kwargs):
        if not session.get('logged_in'):
            # Use path only — never the full URL — to avoid redirect loops through the proxy
            return redirect(url_for('main.login', next=request.path))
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


# ─── Dashboard ────────────────────────────────────────────────────────────────

@bp.route('/dashboard')
@login_required
def dashboard():
    today = date.today()
    total_active = Volunteer.query.filter_by(status='active_volunteer').count()
    total_in_house = Volunteer.query.filter_by(status='in_house').count()

    ending_this_month = Volunteer.query.filter(
        Volunteer.status.in_(['active_volunteer', 'in_house']),
        Volunteer.end_date != None,
        Volunteer.end_date >= today,
        Volunteer.end_date <= date(today.year, today.month, _last_day(today.year, today.month)),
    ).count()

    open_applicants = Volunteer.query.filter_by(status='applicant').count()
    starting_today = Volunteer.query.filter(
        Volunteer.status == 'hired',
        Volunteer.start_date == today,
    ).all()

    recent = Volunteer.query.order_by(Volunteer.created_at.desc()).limit(8).all()
    ending_soon = Volunteer.query.filter(
        Volunteer.status.in_(['active_volunteer', 'in_house']),
        Volunteer.end_date != None,
        Volunteer.end_date >= today,
    ).order_by(Volunteer.end_date).limit(5).all()

    hostels = Hostel.query.all()
    hostel_counts = []
    for h in hostels:
        count = Volunteer.query.filter(
            Volunteer.hostel_id == h.id,
            Volunteer.status.in_(['active_volunteer', 'in_house']),
        ).count()
        hostel_counts.append({'name': h.name, 'count': count})

    return render_template(
        'dashboard.html',
        total_active=total_active,
        total_in_house=total_in_house,
        ending_this_month=ending_this_month,
        open_applicants=open_applicants,
        recent=recent,
        ending_soon=ending_soon,
        starting_today=starting_today,
        hostel_counts=hostel_counts,
        today=today,
    )


def _last_day(year, month):
    import calendar
    return calendar.monthrange(year, month)[1]


# ─── Volunteers ───────────────────────────────────────────────────────────────

@bp.route('/volunteers')
@login_required
def volunteer_list():
    status_filter = request.args.get('status', '')
    hostel_filter = request.args.get('hostel', '')
    search = request.args.get('q', '')

    query = Volunteer.query
    if status_filter:
        query = query.filter_by(status=status_filter)
    if hostel_filter:
        query = query.filter_by(hostel_id=int(hostel_filter))
    if search:
        like = f'%{search}%'
        query = query.filter(
            db.or_(Volunteer.name.ilike(like), Volunteer.email.ilike(like),
                   Volunteer.role.ilike(like), Volunteer.phone.ilike(like))
        )
    volunteers = query.order_by(Volunteer.created_at.desc()).all()
    hostels = Hostel.query.order_by(Hostel.name).all()
    return render_template(
        'volunteers/list.html',
        volunteers=volunteers,
        hostels=hostels,
        status_filter=status_filter,
        hostel_filter=hostel_filter,
        search=search,
        status_labels=STATUS_LABELS,
    )


@bp.route('/volunteers/new', methods=['GET', 'POST'])
@login_required
def volunteer_new():
    hostels = Hostel.query.order_by(Hostel.name).all()
    if request.method == 'POST':
        v = Volunteer(
            name=request.form.get('name', '').strip(),
            email=request.form.get('email', '').strip(),
            phone=request.form.get('phone', '').strip(),
            country=request.form.get('country', '').strip(),
            languages=request.form.get('languages', '').strip(),
            application_text=request.form.get('application_text', '').strip(),
            interview_notes=request.form.get('interview_notes', '').strip(),
            status=request.form.get('status', 'applicant'),
            role=request.form.get('role', '').strip(),
            department=request.form.get('department', '').strip(),
        )
        hid = request.form.get('hostel_id', '')
        if hid:
            v.hostel_id = int(hid)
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
    return render_template('volunteers/form.html', volunteer=None,
                           status_labels=STATUS_LABELS, hostels=hostels)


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


@bp.route('/volunteers/<int:vid>/edit', methods=['GET', 'POST'])
@login_required
def volunteer_edit(vid):
    v = Volunteer.query.get_or_404(vid)
    hostels = Hostel.query.order_by(Hostel.name).all()
    if request.method == 'POST':
        v.name = request.form.get('name', '').strip()
        v.email = request.form.get('email', '').strip()
        v.phone = request.form.get('phone', '').strip()
        v.country = request.form.get('country', '').strip()
        v.languages = request.form.get('languages', '').strip()
        v.application_text = request.form.get('application_text', '').strip()
        v.interview_notes = request.form.get('interview_notes', '').strip()
        v.role = request.form.get('role', '').strip()
        v.department = request.form.get('department', '').strip()
        hid = request.form.get('hostel_id', '')
        v.hostel_id = int(hid) if hid else None
        sd = request.form.get('start_date')
        ed = request.form.get('end_date')
        v.start_date = datetime.strptime(sd, '%Y-%m-%d').date() if sd else None
        v.end_date = datetime.strptime(ed, '%Y-%m-%d').date() if ed else None
        db.session.commit()
        flash('Profile updated.', 'success')
        return redirect(url_for('main.volunteer_detail', vid=v.id))
    return render_template('volunteers/form.html', volunteer=v,
                           status_labels=STATUS_LABELS, hostels=hostels)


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
    email_msg = ''

    if new_status == 'approved_for_interview' and old_status != 'approved_for_interview':
        from email_utils import send_interview_approval_email
        ok = send_interview_approval_email(v, settings)
        email_msg = 'Interview invitation email sent.' if ok else 'Status updated (email failed — check SMTP settings).'

    elif new_status == 'hired' and old_status != 'hired':
        from email_utils import send_hired_email
        ok = send_hired_email(v, settings)
        email_msg = 'Welcome email sent.' if ok else 'Status updated (email failed — check SMTP settings).'

    msg = f'Status changed to "{STATUS_LABELS[new_status]}".'
    if email_msg:
        msg += f' {email_msg}'
    flash(msg, 'success' if 'failed' not in email_msg else 'warning')
    return redirect(url_for('main.volunteer_detail', vid=vid))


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


# ─── Arrival confirmation ─────────────────────────────────────────────────────

@bp.route('/confirm-arrival')
def confirm_arrival():
    vid = request.args.get('vid', type=int)
    action = request.args.get('action', '')
    token = request.args.get('token', '')

    if not vid or action not in ('arrived', 'noshow') or not token:
        flash('Invalid confirmation link.', 'danger')
        if session.get('logged_in'):
            return redirect(url_for('main.dashboard'))
        return redirect(url_for('main.login'))

    expected_type = 'arrival_sent' if action == 'arrived' else 'arrival_noshow_token'
    log = ReminderLog.query.filter_by(
        volunteer_id=vid,
        reminder_type=expected_type,
        token=token,
    ).first()

    if not log:
        flash('This confirmation link is invalid or has already been used.', 'danger')
        if session.get('logged_in'):
            return redirect(url_for('main.dashboard'))
        return redirect(url_for('main.login'))

    v = Volunteer.query.get_or_404(vid)

    if action == 'arrived':
        v.status = 'in_house'
        emp = Employee(
            name=v.name,
            email=v.email,
            phone=v.phone,
            country=v.country,
            languages=v.languages,
            hostel_id=v.hostel_id,
            role=v.role,
            start_date=v.start_date,
            end_date=v.end_date,
            status='active',
            notes=f'Auto-registered on arrival confirmation — {date.today().strftime("%B %d, %Y")}',
            created_from_volunteer_id=v.id,
        )
        db.session.add(emp)
        db.session.delete(log)
        db.session.commit()
        flash(f'{v.name} confirmed as arrived. Status moved to "In House". Employee record created.', 'success')
        if session.get('logged_in'):
            return redirect(url_for('main.employee_detail', eid=emp.id))
        session['logged_in_temp_redirect'] = url_for('main.employee_detail', eid=emp.id)
        return redirect(url_for('main.login'))

    else:
        v.no_show = True
        note_line = f'\n[No-show recorded on {date.today()}]'
        v.interview_notes = (v.interview_notes or '') + note_line
        db.session.delete(log)
        db.session.commit()
        flash(f'{v.name} marked as no-show. Profile updated for manual follow-up.', 'warning')
        if session.get('logged_in'):
            return redirect(url_for('main.volunteer_detail', vid=v.id))
        return redirect(url_for('main.login'))


# ─── Schedule (Calendar Grid) ─────────────────────────────────────────────────

@bp.route('/schedule')
@login_required
def schedule():
    from calendar import monthrange
    import json

    volunteers = Volunteer.query.filter(
        Volunteer.status.in_(['hired', 'in_house', 'active_volunteer']),
        Volunteer.start_date != None,
        Volunteer.end_date != None,
    ).order_by(Volunteer.start_date).all()

    hostels = Hostel.query.order_by(Hostel.name).all()

    color_map = {}
    for i, v in enumerate(Volunteer.query.order_by(Volunteer.id).all()):
        color_map[v.id] = PASTEL_PALETTE[i % len(PASTEL_PALETTE)]

    today = date.today()
    vol_data = []
    for v in volunteers:
        c = color_map.get(v.id, PASTEL_PALETTE[0])
        days_left = v.days_until_end()
        vol_data.append({
            'id': v.id,
            'name': v.name,
            'hostel_id': v.hostel_id,
            'hostel_name': v.hostel.name if v.hostel else 'No Hostel',
            'start': v.start_date.isoformat(),
            'end': v.end_date.isoformat(),
            'days_left': days_left,
            'color_bg': c['bg'],
            'color_text': c['text'],
            'url': url_for('main.volunteer_detail', vid=v.id),
        })

    hostel_data = [{'id': h.id, 'name': h.name} for h in hostels]

    return render_template(
        'schedule.html',
        vol_data_json=json.dumps(vol_data),
        hostel_data_json=json.dumps(hostel_data),
        hostels=hostels,
        today=today.isoformat(),
        color_map=color_map,
        volunteers=volunteers,
        pastel_palette=PASTEL_PALETTE,
    )


# ─── Employees ────────────────────────────────────────────────────────────────

@bp.route('/employees')
@login_required
def employee_list():
    search = request.args.get('q', '')
    hostel_filter = request.args.get('hostel', '')
    query = Employee.query
    if search:
        like = f'%{search}%'
        query = query.filter(
            db.or_(Employee.name.ilike(like), Employee.email.ilike(like),
                   Employee.role.ilike(like))
        )
    if hostel_filter:
        query = query.filter_by(hostel_id=int(hostel_filter))
    employees = query.order_by(Employee.created_at.desc()).all()
    hostels = Hostel.query.order_by(Hostel.name).all()
    return render_template('employees/list.html', employees=employees,
                           hostels=hostels, search=search, hostel_filter=hostel_filter)


@bp.route('/employees/new', methods=['GET', 'POST'])
@login_required
def employee_new():
    hostels = Hostel.query.order_by(Hostel.name).all()
    if request.method == 'POST':
        e = Employee(
            name=request.form.get('name', '').strip(),
            email=request.form.get('email', '').strip(),
            phone=request.form.get('phone', '').strip(),
            country=request.form.get('country', '').strip(),
            languages=request.form.get('languages', '').strip(),
            role=request.form.get('role', '').strip(),
            status=request.form.get('status', 'active').strip(),
            notes=request.form.get('notes', '').strip(),
        )
        hid = request.form.get('hostel_id', '')
        if hid:
            e.hostel_id = int(hid)
        sd = request.form.get('start_date')
        ed = request.form.get('end_date')
        if sd:
            e.start_date = datetime.strptime(sd, '%Y-%m-%d').date()
        if ed:
            e.end_date = datetime.strptime(ed, '%Y-%m-%d').date()
        db.session.add(e)
        db.session.commit()
        flash(f'{e.name} added.', 'success')
        return redirect(url_for('main.employee_detail', eid=e.id))
    return render_template('employees/form.html', employee=None, hostels=hostels)


@bp.route('/employees/<int:eid>')
@login_required
def employee_detail(eid):
    e = Employee.query.get_or_404(eid)
    volunteer = Volunteer.query.get(e.created_from_volunteer_id) if e.created_from_volunteer_id else None
    return render_template('employees/detail.html', employee=e, volunteer=volunteer)


@bp.route('/employees/<int:eid>/edit', methods=['GET', 'POST'])
@login_required
def employee_edit(eid):
    e = Employee.query.get_or_404(eid)
    hostels = Hostel.query.order_by(Hostel.name).all()
    if request.method == 'POST':
        e.name = request.form.get('name', '').strip()
        e.email = request.form.get('email', '').strip()
        e.phone = request.form.get('phone', '').strip()
        e.country = request.form.get('country', '').strip()
        e.languages = request.form.get('languages', '').strip()
        e.role = request.form.get('role', '').strip()
        e.status = request.form.get('status', 'active').strip()
        e.notes = request.form.get('notes', '').strip()
        hid = request.form.get('hostel_id', '')
        e.hostel_id = int(hid) if hid else None
        sd = request.form.get('start_date')
        ed = request.form.get('end_date')
        e.start_date = datetime.strptime(sd, '%Y-%m-%d').date() if sd else None
        e.end_date = datetime.strptime(ed, '%Y-%m-%d').date() if ed else None
        db.session.commit()
        flash('Employee record updated.', 'success')
        return redirect(url_for('main.employee_detail', eid=e.id))
    return render_template('employees/form.html', employee=e, hostels=hostels)


@bp.route('/employees/<int:eid>/delete', methods=['POST'])
@login_required
def employee_delete(eid):
    e = Employee.query.get_or_404(eid)
    name = e.name
    db.session.delete(e)
    db.session.commit()
    flash(f'{name} deleted.', 'info')
    return redirect(url_for('main.employee_list'))


# ─── Hostels (settings sub-resource) ─────────────────────────────────────────

@bp.route('/hostels/add', methods=['POST'])
@login_required
def hostel_add():
    name = request.form.get('hostel_name', '').strip()
    if name:
        if not Hostel.query.filter_by(name=name).first():
            db.session.add(Hostel(name=name))
            db.session.commit()
            flash(f'Hostel "{name}" added.', 'success')
        else:
            flash(f'Hostel "{name}" already exists.', 'warning')
    return redirect(url_for('main.settings'))


@bp.route('/hostels/<int:hid>/delete', methods=['POST'])
@login_required
def hostel_delete(hid):
    h = Hostel.query.get_or_404(hid)
    name = h.name
    Volunteer.query.filter_by(hostel_id=hid).update({'hostel_id': None})
    Employee.query.filter_by(hostel_id=hid).update({'hostel_id': None})
    db.session.delete(h)
    db.session.commit()
    flash(f'Hostel "{name}" removed.', 'info')
    return redirect(url_for('main.settings'))


@bp.route('/hostels/<int:hid>/rename', methods=['POST'])
@login_required
def hostel_rename(hid):
    h = Hostel.query.get_or_404(hid)
    new_name = request.form.get('new_name', '').strip()
    if new_name:
        h.name = new_name
        db.session.commit()
        flash(f'Hostel renamed to "{new_name}".', 'success')
    return redirect(url_for('main.settings'))


# ─── Settings ─────────────────────────────────────────────────────────────────

@bp.route('/settings', methods=['GET', 'POST'])
@login_required
def settings():
    if request.method == 'POST':
        keys = [
            'calendly_link', 'onboarding_link', 'feedback_form_link',
            'reminder_days', 'manager_email', 'smtp_host', 'smtp_port',
            'smtp_user', 'smtp_password', 'email_from', 'app_base_url',
        ]
        for key in keys:
            val = request.form.get(key, '').strip()
            set_setting(key, val)
        flash('Settings saved.', 'success')
        return redirect(url_for('main.settings'))

    current = get_all_settings()
    hostels = Hostel.query.order_by(Hostel.name).all()
    return render_template('settings.html', settings=current, hostels=hostels)


@bp.route('/api/trigger-reminders', methods=['POST'])
@login_required
def trigger_reminders():
    from scheduler import check_end_of_experience_reminders, check_arrival_notifications
    import flask
    app_obj = flask.current_app._get_current_object()
    check_end_of_experience_reminders(app_obj)
    check_arrival_notifications(app_obj)
    flash('Reminder and arrival checks triggered manually.', 'info')
    return redirect(url_for('main.settings'))
