// 자동 생성 파일 — scripts/sync-functions.mjs 가 만든다. 직접 고치지 말 것.
// Shared photo ordering and compatibility for old single-photo profiles.
export const MAX_PROFILE_PHOTOS = 4;
export function profilePhotos(profile) {
 const source = Array.isArray(profile?.photos) ? profile.photos : profile?.avatar ? [profile.avatar] : [];
 return [...new Set(source.filter(p => typeof p === 'string' && p))].slice(0, MAX_PROFILE_PHOTOS);
}
export function photoIndex(index, length) {
 return length > 0 ? ((Math.trunc(Number(index) || 0) % length) + length) % length : 0;
}
export function profilePhotoUpdate(body, current) {
 let photos = profilePhotos(current);
 if (Object.hasOwn(body, 'photos')) {
  if (!Array.isArray(body.photos) || body.photos.length > MAX_PROFILE_PHOTOS) throw Object.assign(new Error('사진은 최대 4장까지 등록할 수 있어.'), {status:400});
  photos = body.photos;
 } else if (body.avatar != null) photos = body.avatar ? [body.avatar, ...photos.slice(1)] : [];
 if (photos.some(p => typeof p !== 'string' || !/^data:image\/(png|jpeg|webp);base64,[a-zA-Z0-9+/=]+$/.test(p)) || photos.reduce((n,p) => n+p.length, 0) > 260000)
  throw Object.assign(new Error('사진 크기가 너무 커. 다른 사진으로 골라줘.'), {status:400});
 photos = [...new Set(photos)];
 return {photos, avatar:photos[0] || null};
}
