import smtplib
import logging
from email.mime.text import MIMEText
from email.mime.multipart import MIMEMultipart

logger = logging.getLogger(__name__)


def send_email(subject, body_html, to_email, settings):
    host = settings.get('smtp_host', 'smtp.gmail.com')
    port = int(settings.get('smtp_port', 587))
    user = settings.get('smtp_user', '')
    password = settings.get('smtp_password', '')
    from_addr = settings.get('email_from', '') or user

    if not user or not password or not to_email:
        logger.warning('Email skipped — SMTP credentials or recipient not configured')
        return False

    try:
        msg = MIMEMultipart('alternative')
        msg['Subject'] = subject
        msg['From'] = from_addr
        msg['To'] = to_email
        msg.attach(MIMEText(body_html, 'html'))

        with smtplib.SMTP(host, port) as server:
            server.ehlo()
            server.starttls()
            server.login(user, password)
            server.sendmail(from_addr, to_email, msg.as_string())
        logger.info('Email sent to %s: %s', to_email, subject)
        return True
    except Exception as e:
        logger.error('Failed to send email to %s: %s', to_email, e)
        return False


def send_interview_approval_email(volunteer, settings):
    calendly = settings.get('calendly_link', '')
    subject = f'Interview Invitation — {volunteer.name}'
    body = f"""
    <p>Dear {volunteer.name},</p>
    <p>We are pleased to let you know that your application has been reviewed and
    you have been approved to move on to the interview stage.</p>
    <p>Please use the link below to schedule a call at a time that works for you:</p>
    <p><a href="{calendly}" style="font-size:16px">{calendly or '(Calendly link not configured)'}</a></p>
    <p>We look forward to speaking with you!</p>
    <p>Best regards,<br>The Volunteer Team</p>
    """
    return send_email(subject, body, volunteer.email, settings)


def send_hired_email(volunteer, settings):
    onboarding = settings.get('onboarding_link', '')
    subject = f'Welcome to the Team, {volunteer.name}!'
    body = f"""
    <p>Dear {volunteer.name},</p>
    <p>Congratulations! We are thrilled to officially welcome you as a volunteer.</p>
    <p>Your application has been accepted and we cannot wait to have you on board.</p>
    <p>Please complete your onboarding using the link below:</p>
    <p><a href="{onboarding}" style="font-size:16px">{onboarding or '(Onboarding link not configured)'}</a></p>
    <p>If you have any questions, please don't hesitate to reach out.</p>
    <p>Best regards,<br>The Volunteer Team</p>
    """
    return send_email(subject, body, volunteer.email, settings)


def send_arrival_notification(volunteer, settings, arrived_url, noshow_url):
    manager_email = settings.get('manager_email', '')
    hostel_name = volunteer.hostel.name if volunteer.hostel else 'Not assigned'
    subject = f'Arrival check: {volunteer.name} is scheduled to start today'
    body = f"""
    <p>Hello,</p>
    <p><strong>{volunteer.name}</strong> is scheduled to start today
    ({volunteer.start_date.strftime('%B %d, %Y') if volunteer.start_date else '—'}).</p>
    <table style="border-collapse:collapse;margin:16px 0">
      <tr><td style="padding:4px 12px 4px 0;color:#666">Email</td><td><strong>{volunteer.email}</strong></td></tr>
      <tr><td style="padding:4px 12px 4px 0;color:#666">Phone</td><td><strong>{volunteer.phone or '—'}</strong></td></tr>
      <tr><td style="padding:4px 12px 4px 0;color:#666">Hostel</td><td><strong>{hostel_name}</strong></td></tr>
      <tr><td style="padding:4px 12px 4px 0;color:#666">Role</td><td><strong>{volunteer.role or '—'}</strong></td></tr>
    </table>
    <p>Did they arrive?</p>
    <p>
      <a href="{arrived_url}"
         style="background:#22c55e;color:#fff;padding:10px 20px;border-radius:6px;text-decoration:none;margin-right:12px;font-weight:bold">
        ✓ Yes, they arrived
      </a>
      &nbsp;
      <a href="{noshow_url}"
         style="background:#ef4444;color:#fff;padding:10px 20px;border-radius:6px;text-decoration:none;font-weight:bold">
        ✗ Did not show up
      </a>
    </p>
    <p style="color:#999;font-size:12px">This is an automated message. Links expire after 48 hours.</p>
    """
    return send_email(subject, body, manager_email, settings)


def send_end_of_experience_reminder(volunteer, settings):
    manager_email = settings.get('manager_email', '')
    feedback_link = settings.get('feedback_form_link', '')
    days = volunteer.days_until_end()
    subject = f'Action Required: {volunteer.name} ending soon ({days} days)'
    body = f"""
    <p>Hello,</p>
    <p>This is a reminder that <strong>{volunteer.name}</strong>
    ({volunteer.role or 'volunteer'} — {volunteer.department or (volunteer.hostel.name if volunteer.hostel else 'unassigned')})
    has a finish date of <strong>{volunteer.end_date}</strong>
    ({days} day{'s' if days != 1 else ''} remaining).</p>
    <p>Please review their work and complete the feedback form before their end date:</p>
    <p><a href="{feedback_link}">{feedback_link or '(Feedback form not configured)'}</a></p>
    <p style="color:#999;font-size:12px">This reminder was sent automatically.</p>
    """
    return send_email(subject, body, manager_email, settings)
