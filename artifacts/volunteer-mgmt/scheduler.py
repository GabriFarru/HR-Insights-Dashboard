import logging
from datetime import datetime, timedelta
from apscheduler.schedulers.background import BackgroundScheduler

logger = logging.getLogger(__name__)
_scheduler = None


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
            Volunteer.status == 'active_volunteer',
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

            sent = send_end_of_experience_reminder(v, settings)
            if sent:
                db.session.add(ReminderLog(
                    volunteer_id=v.id,
                    reminder_type='end_of_experience',
                ))
                db.session.commit()
                logger.info('End-of-experience reminder sent for volunteer %s', v.name)


def start_scheduler(app):
    global _scheduler
    if _scheduler and _scheduler.running:
        return
    _scheduler = BackgroundScheduler()
    _scheduler.add_job(
        func=check_end_of_experience_reminders,
        args=[app],
        trigger='cron',
        hour=8,
        minute=0,
        id='end_of_experience_reminder',
        replace_existing=True,
    )
    _scheduler.start()
    logger.info('Scheduler started — daily reminder job active at 08:00 UTC')
