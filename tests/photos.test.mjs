import test from 'node:test';
import assert from 'node:assert/strict';
import {profilePhotos,profilePhotoUpdate,photoIndex} from '../public/photo-gallery.js';
import {normalizeProfile} from '../public/core.js';

const a='data:image/jpeg;base64,AA==',b='data:image/png;base64,AQ==';
test('예전 단일 사진을 유지하고 새 사진 순서와 대표 사진을 함께 바꿈',()=>{
 assert.deepEqual(profilePhotos({avatar:a}),[a]);
 assert.deepEqual(normalizeProfile({nickname:'제이',onboarded:true,avatar:a}).photos,[a]);
 assert.deepEqual(profilePhotoUpdate({}, {avatar:a}),{photos:[a],avatar:a});
 assert.deepEqual(profilePhotoUpdate({photos:[b,a]}, {avatar:a}),{photos:[b,a],avatar:b});
 assert.deepEqual(profilePhotoUpdate({avatar:a},{photos:[b,a]}),{photos:[a],avatar:a});
 assert.deepEqual(profilePhotoUpdate({photos:[]},{photos:[a,b]}),{photos:[],avatar:null});
});
test('사진 4장 제한, 입력 형식과 전체 크기를 검증하며 잘못된 입력을 묵살하지 않음',()=>{
 for(const photos of [null,'x',[a,a,a,a,a],['https://example.com/photo.jpg'],[4],['data:image/svg+xml;base64,AA==']])assert.throws(()=>profilePhotoUpdate({photos},{}));
 assert.throws(()=>profilePhotoUpdate({photos:['data:image/jpeg;base64,'+'A'.repeat(260000)]},{}));
 assert.deepEqual(profilePhotos({avatar:a,photos:[]}),[]);
 assert.deepEqual(profilePhotos({photos:[a,b,a]}),[a,b]);
});
test('사진 넘김은 양 끝에서 연결되고 사진이 없거나 한 장이어도 안전함',()=>{
 assert.equal(photoIndex(-1,4),3);assert.equal(photoIndex(4,4),0);
 assert.equal(photoIndex(30,1),0);assert.equal(photoIndex(-1,0),0);assert.equal(photoIndex('bad',4),0);
});
