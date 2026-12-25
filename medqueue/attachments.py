import time
import uuid
from pathlib import Path

import cloudinary
import cloudinary.uploader
import cloudinary.utils
from django.conf import settings


class InvalidClinicAttachment(Exception):
    pass


class CloudinaryUnavailable(Exception):
    pass


class InvalidProfilePhoto(Exception):
    pass


class InvalidClinicImage(Exception):
    pass


MAX_CLINIC_ATTACHMENT_BYTES = 5 * 1024 * 1024
MAX_PROFILE_PHOTO_BYTES = 5 * 1024 * 1024
MAX_CLINIC_IMAGE_BYTES = 5 * 1024 * 1024

ALLOWED_FORMATS = {
    '.pdf': ('raw', 'pdf', 'application/pdf', b'%PDF-'),
    '.jpg': ('image', 'jpg', 'image/jpeg', b'\xff\xd8\xff'),
    '.jpeg': ('image', 'jpg', 'image/jpeg', b'\xff\xd8\xff'),
    '.png': ('image', 'png', 'image/png', b'\x89PNG\r\n\x1a\n'),
}


def validate_clinic_attachment(uploaded_file):
    suffix = Path(uploaded_file.name).suffix.lower()
    expected = ALLOWED_FORMATS.get(suffix)
    if expected is None:
        raise InvalidClinicAttachment('Use a PDF, PNG, or JPEG attachment.')
    if uploaded_file.size < 1:
        raise InvalidClinicAttachment('The attachment cannot be empty.')
    if uploaded_file.size > MAX_CLINIC_ATTACHMENT_BYTES:
        raise InvalidClinicAttachment('The attachment exceeds the 5 MB size limit.')

    resource_type, file_format, content_type, signature = expected
    provided_content_type = getattr(uploaded_file, 'content_type', None)
    if provided_content_type not in (
        None,
        '',
        content_type,
        'application/octet-stream',
    ):
        raise InvalidClinicAttachment(
            'The attachment content type does not match its format.'
        )

    try:
        header = uploaded_file.read(len(signature))
    finally:
        uploaded_file.seek(0)
    if not header.startswith(signature):
        raise InvalidClinicAttachment(
            'The attachment content does not match its file format.'
        )
    return resource_type, file_format


def _configure_cloudinary():
    cloud_name = settings.CLOUDINARY_CLOUD_NAME
    api_key = settings.CLOUDINARY_API_KEY
    api_secret = settings.CLOUDINARY_API_SECRET
    if not all((cloud_name, api_key, api_secret)):
        raise CloudinaryUnavailable('Cloudinary credentials are not configured.')
    cloudinary.config(
        cloud_name=cloud_name,
        api_key=api_key,
        api_secret=api_secret,
        secure=True,
    )


def upload_clinic_application_attachment(uploaded_file):
    resource_type, file_format = validate_clinic_attachment(uploaded_file)
    _configure_cloudinary()
    identifier = uuid.uuid4().hex
    public_id = (
        identifier if resource_type == 'image' else f'{identifier}.{file_format}'
    )
    try:
        result = cloudinary.uploader.upload(
            uploaded_file,
            resource_type=resource_type,
            type='authenticated',
            folder='medqueue/clinic-applications',
            public_id=public_id,
            overwrite=False,
        )
    except Exception as exc:
        raise CloudinaryUnavailable(
            'Cloudinary could not store the attachment.'
        ) from exc

    if not result.get('public_id'):
        raise CloudinaryUnavailable('Cloudinary returned no attachment identifier.')
    return {
        'attachment_public_id': result['public_id'],
        'attachment_resource_type': result.get('resource_type', resource_type),
        'attachment_format': result.get('format', file_format),
    }


def clinic_application_attachment_url(application):
    if not application.attachment_public_id or not application.attachment_format:
        raise CloudinaryUnavailable('This application has no stored attachment.')
    _configure_cloudinary()
    try:
        return cloudinary.utils.private_download_url(
            application.attachment_public_id,
            application.attachment_format,
            resource_type=application.attachment_resource_type,
            type='authenticated',
            expires_at=int(time.time()) + 300,
            attachment=True,
        )
    except Exception as exc:
        raise CloudinaryUnavailable(
            'Cloudinary could not create a secure download link.'
        ) from exc


def validate_profile_photo(uploaded_file):
    _validate_image(
        uploaded_file,
        InvalidProfilePhoto,
        'profile photo',
        MAX_PROFILE_PHOTO_BYTES,
    )


def validate_clinic_image(uploaded_file):
    _validate_image(
        uploaded_file, InvalidClinicImage, 'clinic image', MAX_CLINIC_IMAGE_BYTES
    )


def _validate_image(uploaded_file, error_type, image_label, max_bytes):
    suffix = Path(uploaded_file.name).suffix.lower()
    expected = {
        '.jpg': ('image/jpeg', b'\xff\xd8\xff'),
        '.jpeg': ('image/jpeg', b'\xff\xd8\xff'),
        '.png': ('image/png', b'\x89PNG\r\n\x1a\n'),
        '.webp': ('image/webp', b'RIFF'),
    }.get(suffix)
    if expected is None:
        raise error_type(f'Use a JPEG, PNG, or WebP {image_label}.')
    if uploaded_file.size < 1:
        raise error_type(f'The {image_label} cannot be empty.')
    if uploaded_file.size > max_bytes:
        raise error_type(f'The {image_label} exceeds the 5 MB size limit.')

    content_type, signature = expected
    provided_content_type = getattr(uploaded_file, 'content_type', None)
    if provided_content_type not in (
        None,
        '',
        content_type,
        'application/octet-stream',
    ):
        raise error_type('The image content type does not match its format.')

    try:
        header = uploaded_file.read(12 if suffix == '.webp' else len(signature))
    finally:
        uploaded_file.seek(0)
    if not header.startswith(signature) or (
        suffix == '.webp' and header[8:12] != b'WEBP'
    ):
        raise error_type('The image content does not match its file format.')


def _upload_public_image(uploaded_file, folder, image_label):
    _configure_cloudinary()
    try:
        result = cloudinary.uploader.upload(
            uploaded_file,
            resource_type='image',
            type='upload',
            folder=folder,
            public_id=uuid.uuid4().hex,
            overwrite=False,
        )
    except Exception as exc:
        raise CloudinaryUnavailable(
            f'Cloudinary could not store the {image_label}.'
        ) from exc
    if not result.get('public_id'):
        raise CloudinaryUnavailable(f'Cloudinary returned no {image_label} identifier.')
    return result['public_id']


def upload_profile_photo(uploaded_file):
    validate_profile_photo(uploaded_file)
    return _upload_public_image(
        uploaded_file, 'medqueue/profile-photos', 'profile photo'
    )


def upload_clinic_profile_photo(uploaded_file, clinic_id):
    validate_clinic_image(uploaded_file)
    return _upload_public_image(
        uploaded_file,
        f'medqueue/clinics/{clinic_id}/profile',
        'clinic profile image',
    )


def upload_clinic_gallery_photo(uploaded_file, clinic_id):
    validate_clinic_image(uploaded_file)
    return _upload_public_image(
        uploaded_file,
        f'medqueue/clinics/{clinic_id}/photos',
        'clinic photo',
    )


def _delete_public_image(public_id, image_label):
    if not public_id:
        return
    _configure_cloudinary()
    try:
        cloudinary.uploader.destroy(public_id, resource_type='image', type='upload')
    except Exception as exc:
        raise CloudinaryUnavailable(
            f'Cloudinary could not remove the {image_label}.'
        ) from exc


def delete_profile_photo(public_id):
    _delete_public_image(public_id, 'profile photo')


def delete_clinic_image(public_id):
    _delete_public_image(public_id, 'clinic image')


def profile_photo_url(public_id):
    if not public_id or not settings.CLOUDINARY_CLOUD_NAME:
        return None
    cloudinary.config(cloud_name=settings.CLOUDINARY_CLOUD_NAME, secure=True)
    return cloudinary.utils.cloudinary_url(
        public_id,
        secure=True,
        width=256,
        height=256,
        crop='fill',
        gravity='face',
    )[0]


def clinic_image_url(public_id):
    if not public_id or not settings.CLOUDINARY_CLOUD_NAME:
        return None
    cloudinary.config(cloud_name=settings.CLOUDINARY_CLOUD_NAME, secure=True)
    return cloudinary.utils.cloudinary_url(
        public_id,
        secure=True,
        width=640,
        height=420,
        crop='fill',
    )[0]
