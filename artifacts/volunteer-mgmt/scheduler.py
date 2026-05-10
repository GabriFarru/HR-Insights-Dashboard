import logging
from datetime import datetime, timedelta
from apscheduler.schedulers.background import BackgroundScheduler

logger = logging.getLogger(__name__)
_scheduler = None


def check_arrival_notifications(app):
    with app.app_context():
        from flask import url_for
        from models import db, Volunteer, ReminderLog
        from settings_helper import get_all_settings
        from email_utils import send_arrival_notification

        settings = get_all_settings()
        today = datetime.utcnow().date()

        volunteers = Volunteer.query.filter(
            Volunteer.status == 'hired',
            Volunteer.start_date == today,
            Volunteer.no_show == False,
        ).all()

        for v in volunteers:
            already_sent = ReminderLog.query.filter_by(
                volunteer_id=v.id,
                reminder_type='arrival_sent',
            ).filter(
                ReminderLog.sent_at >= datetime.utcnow().replace(
                    hour=0, minute=0, second=0, microsecond=0
                )
            ).first()

            if already_sent:
                continue

            token_arrived = ReminderLog.generate_token()
            token_noshow = ReminderLog.generate_token()

            base = _get_base_url(settings)
            arrived_url = f"{base}/volunteer-mgmt/confirm-arrival?vid={v.id}&action=arrived&token={token_arrived}"
            noshow_url = f"{base}/volunteer-mgmt/confirm-arrival?vid={v.id}&action=noshow&token={token_noshow}"

            ok = send_arrival_notification(v, settings, arrived_url, noshow_url)
            if ok:
                db.session.add(ReminderLog(
                    volunteer_id=v.id,
                    reminder_type='arrival_sent',
                    token=token_arrived,
                ))
                db.session.add(ReminderLog(
                    volunteer_id=v.id,
                    reminder_type='arrival_noshow_token',
                    token=token_noshow,
                ))
                db.session.commit()
                logger.info('Arrival notification sent for volunteer %s', v.name)


def check_end_of_experience_reminders(app):
    with app.app_context():
        from models import db, Volunteer, ReminderLog
        from settings_helper import get_all_settings
        from email_utils import send_end_of_experience_reminder

        settings = get_all_settings()
        days_before = int(settings.get('reminder_days', '7'))
        today = datetime.utcnow().date()
        cutoff = today + timedelta(days=days_before)

        volunteers = Volunteer.query.filter(
            Volunteer.status.in_(['active_volunteer', 'in_house']),
            Volunteer.end_date != None,
            Volunteer.end_date <= cutoff,
            Volunteer.end_date >= today,
        ).all()

        for v in volunteers:
            already_sent = ReminderLog.query.filter_by(
                volunteer_id=v.id,
                reminder_type='end_of_experience',
            ).filter(
                ReminderLog.sent_at >= datetime.utcnow().replace(
                    hour=0, minute=0, second=0, microsecond=0
                )
            ).first()

            if already_sent:
                continue

            ok = send_end_of_experience_reminder(v, settings)
            if ok:
                db.session.add(ReminderLog(
                    volunteer_id=v.id,
                    reminder_type='end_of_experience',
                ))
                db.session.commit()
                logger.info('End-of-experience reminder sent for volunteer %s', v.name)


def _get_base_url(settings):
    host = settings.get('app_base_url', '')
    if not host:
        import os
        replit_domain = os.environ.get('REPLIT_DEV_DOMAIN', '')
        if replit_domain:
            return f'https://{replit_domain}'
    return host or 'http://localhost:5000'


def start_scheduler(app):
    global _scheduler
    if _scheduler and _scheduler.running:
        return
    _scheduler = BackgroundScheduler()
    _scheduler.add_job(
        func=check_arrival_notifications,
        args=[app],
        trigger='cron', hour=7, minute=30,
        id='arrival_notifications', replace_existing=True,
    )
    _scheduler.add_job(
        func=check_end_of_experience_reminders,
        args=[app],
        trigger='cron', hour=8, minute=0,
        id='end_of_experience_reminder', replace_existing=True,
    )
    _scheduler.start()
    logger.info('Scheduler started — daily jobs active')
