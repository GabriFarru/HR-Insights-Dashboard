import os
import logging
from flask import Flask
from werkzeug.middleware.proxy_fix import ProxyFix
from models import db
from routes import bp
from scheduler import start_scheduler

logging.basicConfig(level=logging.INFO, format='%(asctime)s %(levelname)s %(name)s: %(message)s')


def create_app():
    BASE_DIR = os.path.dirname(os.path.abspath(__file__))
    app = Flask(
        __name__,
        static_url_path='/volunteer-mgmt/static',
        static_folder='static',
        template_folder='templates',
    )
    app.config['SQLALCHEMY_DATABASE_URI'] = f'sqlite:///{os.path.join(BASE_DIR, "volunteer_mgmt.db")}'
    app.config['SQLALCHEMY_TRACK_MODIFICATIONS'] = False
    app.config['SECRET_KEY'] = os.environ.get('SECRET_KEY', 'vms-dev-secret-key-2024')
    # Tell Flask it's behind the Replit HTTPS proxy so it sets Secure cookies correctly
    app.wsgi_app = ProxyFix(app.wsgi_app, x_for=1, x_proto=1, x_host=1, x_prefix=1)
    # Cross-site iframe: SameSite=None requires Secure flag
    app.config['SESSION_COOKIE_SAMESITE'] = 'None'
    app.config['SESSION_COOKIE_SECURE'] = True

    db.init_app(app)
    app.register_blueprint(bp)

    @app.route('/')
    def root_redirect():
        from flask import redirect
        return redirect('/volunteer-mgmt/')

    with app.app_context():
        db.create_all()
        from settings_helper import init_default_settings
        init_default_settings()

    return app


if __name__ == '__main__':
    app = create_app()
    start_scheduler(app)
    port = int(os.environ.get('PORT', 5000))
    app.run(host='0.0.0.0', port=port, debug=False, use_reloader=False)
