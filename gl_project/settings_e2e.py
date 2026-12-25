from gl_project import settings as base_settings

BASE_DIR = base_settings.BASE_DIR
CORS_ALLOWED_ORIGINS = base_settings.CORS_ALLOWED_ORIGINS

for setting_name in dir(base_settings):
    if setting_name.isupper():
        globals()[setting_name] = getattr(base_settings, setting_name)

DATABASES = {
    'default': {
        'ENGINE': 'django.db.backends.sqlite3',
        'NAME': BASE_DIR / '.e2e-test.sqlite3',
    }
}
CORS_ALLOWED_ORIGINS = list(
    dict.fromkeys([*CORS_ALLOWED_ORIGINS, 'http://127.0.0.1:5173'])
)
