const https = require('https');
const fs = require('fs');
const path = require('path');

const CLOUD_NAME = 'djjvgubrk';
const UPLOAD_PRESET = 'ml_default';

function slugify(text) {
    if (!text) return 'product';
    return text
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)/g, '')
        .slice(0, 80);
}

function uploadToCloudinary(fileUrl, publicId, resourceType = 'image') {
    return new Promise((resolve, reject) => {
        const postData = JSON.stringify({
            file: fileUrl,
            upload_preset: UPLOAD_PRESET,
            public_id: publicId
        });

        const req = https.request(`https://api.cloudinary.com/v1_1/${CLOUD_NAME}/${resourceType}/upload`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Content-Length': Buffer.byteLength(postData)
            }
        }, (res) => {
            let data = '';
            res.on('data', chunk => data += chunk);
            res.on('end', () => {
                try {
                    const parsed = JSON.parse(data);
                    if (parsed.secure_url) {
                        resolve(parsed.secure_url);
                    } else {
                        reject(new Error(parsed.error ? parsed.error.message : data));
                    }
                } catch (e) {
                    reject(e);
                }
            });
        });

        req.on('error', reject);
        req.write(postData);
        req.end();
    });
}

function updateFirestoreDoc(docId, updateFields) {
    return new Promise((resolve, reject) => {
        const fields = {};
        const fieldPaths = [];

        for (const [k, v] of Object.entries(updateFields)) {
            fieldPaths.push(k);
            if (typeof v === 'string') {
                fields[k] = { stringValue: v };
            } else if (typeof v === 'boolean') {
                fields[k] = { booleanValue: v };
            } else if (typeof v === 'number') {
                fields[k] = { integerValue: String(v) };
            } else if (v === null) {
                fields[k] = { nullValue: null };
            }
        }

        const queryMask = fieldPaths.map(p => `updateMask.fieldPaths=${encodeURIComponent(p)}`).join('&');
        const url = `https://firestore.googleapis.com/v1/projects/creationbyhandi/databases/(default)/documents/products/${docId}?${queryMask}`;

        const postData = JSON.stringify({ fields });

        const req = https.request(url, {
            method: 'PATCH',
            headers: {
                'Content-Type': 'application/json',
                'Content-Length': Buffer.byteLength(postData)
            }
        }, (res) => {
            let data = '';
            res.on('data', chunk => data += chunk);
            res.on('end', () => {
                if (res.statusCode >= 200 && res.statusCode < 300) {
                    resolve(JSON.parse(data));
                } else {
                    reject(new Error(`Firestore error ${res.statusCode}: ${data}`));
                }
            });
        });

        req.on('error', reject);
        req.write(postData);
        req.end();
    });
}

function fetchAllFirestoreProducts() {
    return new Promise((resolve, reject) => {
        const url = 'https://firestore.googleapis.com/v1/projects/creationbyhandi/databases/(default)/documents/products?pageSize=300';
        https.get(url, (res) => {
            let data = '';
            res.on('data', chunk => data += chunk);
            res.on('end', () => {
                try {
                    const parsed = JSON.parse(data);
                    resolve(parsed.documents || []);
                } catch (e) {
                    reject(e);
                }
            });
        }).on('error', reject);
    });
}

async function run() {
    console.log('--- Fetching all products from Firestore to check URLs ---');
    const docs = await fetchAllFirestoreProducts();
    console.log(`Found ${docs.length} products in Firestore.`);

    let updatedCount = 0;

    for (const doc of docs) {
        const id = doc.name.split('/').pop();
        const f = doc.fields || {};
        const title = f.title ? f.title.stringValue : '';
        const currentImg = f.image ? f.image.stringValue : '';
        const currentVid = f.video ? f.video.stringValue : '';
        const slug = slugify(title);

        console.log(`\nChecking: "${title}" (ID: ${id})`);

        // Check Image
        if (currentImg && currentImg.includes('res.cloudinary.com')) {
            const fileName = currentImg.split('/').pop().replace(/\.[^/.]+$/, '');
            if (fileName !== slug) {
                console.log(`  [Image Mismatch] "${fileName}" !== "${slug}". Converting...`);
                try {
                    const newUrl = await uploadToCloudinary(currentImg, slug, 'image');
                    console.log(`  ✔ New SEO Image URL: ${newUrl}`);
                    await updateFirestoreDoc(id, { image: newUrl });
                    updatedCount++;
                } catch (err) {
                    console.error(`  ✖ Failed to convert image: ${err.message}`);
                }
            } else {
                console.log(`  ✔ Image already matches title slug: ${slug}`);
            }
        }

        // Check Video
        if (currentVid && currentVid.includes('res.cloudinary.com')) {
            const vidName = currentVid.split('/').pop().replace(/\.[^/.]+$/, '');
            const vidSlug = `${slug}-reel`;
            if (vidName !== slug && vidName !== vidSlug) {
                console.log(`  [Video Mismatch] "${vidName}" !== "${slug}". Converting...`);
                try {
                    const newVidUrl = await uploadToCloudinary(currentVid, slug, 'video');
                    console.log(`  ✔ New SEO Video URL: ${newVidUrl}`);
                    await updateFirestoreDoc(id, { video: newVidUrl });
                    updatedCount++;
                } catch (err) {
                    console.error(`  ✖ Failed to convert video: ${err.message}`);
                }
            } else {
                console.log(`  ✔ Video already matches title slug: ${slug}`);
            }
        }
    }

    console.log(`\nUpdated ${updatedCount} products in Firestore with SEO URLs.`);

    // Run sync-products.js to sync down to all data/*.json files
    console.log('\n--- Syncing to data/*.json files ---');
    const syncScript = path.join(__dirname, 'sync-products.js');
    require(syncScript);
}

run().catch(err => {
    console.error('Script failed:', err);
});
