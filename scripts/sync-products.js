const fs = require('fs');
const path = require('path');
const https = require('https');

const CATEGORIES = [
    'baskets',
    'flower_bouquets',
    'cakes',
    'balloon_boxes',
    'crates',
    'frames',
    'customized_items',
    'trousseau_packing'
];

const EVENT_SLUGS = [
    'bridal-shower',
    'wedding-home-decor',
    'birthday-event',
    'aqeeqah-decor'
];

const DEFAULT_EVENT_META = {
    'bridal-shower': {
        name: 'Bridal & Baby Shower',
        description: 'Bespoke pastel florals, custom baby shower & bridal backdrops, balloon arches, and gold plinths in Karachi.',
        cover_image: 'assets/images/event-baby-shower.jpg?v=1',
        order: 1
    },
    'wedding-home-decor': {
        name: 'Wedding Home Decor',
        description: 'Opulent floral stages, candlelit Nikah walkways, royal sofa seating arrangements, and grand fairy light tunnels.',
        cover_image: 'assets/images/event-wedding-home-decor.jpg',
        order: 2
    },
    'birthday-event': {
        name: 'Birthday Event',
        description: 'Intimate canopy teepee tents, enchanted fairy lights, marquee letters, and customized theme birthday decor.',
        cover_image: 'assets/images/event-birthday-decor.jpg?v=1',
        order: 3
    },
    'aqeeqah-decor': {
        name: 'Aqeeqah Decor',
        description: 'Royal Lion King jungle themes, personalized baby name marquees, balloon garlands, and bespoke Aqeeqah styling in Karachi.',
        cover_image: 'assets/images/event-aqeeqah-decor.jpg?v=1',
        order: 4
    }
};

function parseFirestoreField(field) {
    if (!field) return null;
    if (field.stringValue !== undefined) return field.stringValue;
    if (field.integerValue !== undefined) return parseInt(field.integerValue, 10);
    if (field.doubleValue !== undefined) return parseFloat(field.doubleValue);
    if (field.booleanValue !== undefined) return field.booleanValue;
    if (field.nullValue !== undefined) return null;
    if (field.arrayValue && field.arrayValue.values) {
        return field.arrayValue.values.map(parseFirestoreField);
    }
    if (field.mapValue && field.mapValue.fields) {
        const obj = {};
        for (const [k, v] of Object.entries(field.mapValue.fields)) {
            obj[k] = parseFirestoreField(v);
        }
        return obj;
    }
    return null;
}

function fetchFirestoreCollection(collectionName) {
    return new Promise((resolve, reject) => {
        const url = `https://firestore.googleapis.com/v1/projects/creationbyhandi/databases/(default)/documents/${collectionName}?pageSize=300`;
        https.get(url, (res) => {
            let data = '';
            res.on('data', chunk => data += chunk);
            res.on('end', () => {
                try {
                    const parsed = JSON.parse(data);
                    if (!parsed.documents) {
                        return resolve([]);
                    }
                    const items = parsed.documents.map(doc => {
                        const id = doc.name.split('/').pop();
                        const fields = doc.fields || {};
                        const obj = { id };
                        for (const [key, val] of Object.entries(fields)) {
                            obj[key] = parseFirestoreField(val);
                        }
                        return obj;
                    });
                    resolve(items);
                } catch (e) {
                    reject(e);
                }
            });
        }).on('error', reject);
    });
}

async function sync() {
    console.log('Fetching live products & events from Firestore...');
    const allProducts = await fetchFirestoreCollection('products');
    console.log(`Fetched ${allProducts.length} total items from Firestore products collection.`);

    const byCategory = {};
    CATEGORIES.forEach(cat => { byCategory[cat] = []; });

    const byEvent = {};
    EVENT_SLUGS.forEach(slug => { byEvent[slug] = []; });

    allProducts.forEach(prod => {
        const cat = prod.category;
        if (byCategory[cat]) {
            byCategory[cat].push(prod);
        } else if (byEvent[cat]) {
            byEvent[cat].push(prod);
        } else {
            console.warn(`Product ${prod.id} has unknown category: ${cat}`);
        }
    });

    const dataDir = path.join(__dirname, '..', 'data');
    if (!fs.existsSync(dataDir)) {
        fs.mkdirSync(dataDir, { recursive: true });
    }

    // 1. Sync 8 Gift Categories
    CATEGORIES.forEach(cat => {
        const items = byCategory[cat] || [];
        items.sort((a, b) => (Number(a.order) || 99) - (Number(b.order) || 99));

        const filePath = path.join(dataDir, `${cat}.json`);
        const jsonContent = JSON.stringify({ products: items }, null, 2);
        fs.writeFileSync(filePath, jsonContent, 'utf8');
        console.log(`✔ Synced ${cat}.json: ${items.length} products`);
    });

    // 2. Sync 4 Event Categories -> data/events/*.json + data/events.json
    const eventsDir = path.join(dataDir, 'events');
    if (!fs.existsSync(eventsDir)) {
        fs.mkdirSync(eventsDir, { recursive: true });
    }

    const compiledEvents = [];
    EVENT_SLUGS.forEach(slug => {
        const eventFile = path.join(eventsDir, `${slug}.json`);
        let existingMeta = {};
        if (fs.existsSync(eventFile)) {
            try {
                existingMeta = JSON.parse(fs.readFileSync(eventFile, 'utf8'));
            } catch (e) {}
        }
        const fallback = DEFAULT_EVENT_META[slug] || {};
        const fbItems = (byEvent[slug] || []).filter(p => p.active !== false);
        fbItems.sort((a, b) => (Number(a.order) || 99) - (Number(b.order) || 99));

        const media = fbItems.map(item => {
            const autoPoster = (item.video && typeof item.video === 'string' && item.video.includes('res.cloudinary.com'))
                ? item.video.replace(/\.(mp4|mov|webm|mkv)(\?.*)?$/i, '.jpg')
                : '';
            return {
                id: item.id,
                title: item.title || '',
                description: item.description || item.shortDescription || '',
                media_type: item.video ? 'video' : 'photo',
                file_url: item.video || item.image || '',
                thumbnail_url: item.image || autoPoster,
                order: Number(item.order) || 1,
                is_active: true
            };
        });

        const firstImgItem = media.find(m => m.thumbnail_url) || media.find(m => m.media_type === 'photo' && m.file_url);
        const firstVidItem = media.find(m => m.media_type === 'video' && m.file_url);

        const categoryObj = {
            name: existingMeta.name || fallback.name,
            slug,
            description: existingMeta.description || fallback.description,
            cover_image: firstImgItem ? (firstImgItem.thumbnail_url || firstImgItem.file_url) : (existingMeta.cover_image || fallback.cover_image),
            video: firstVidItem ? firstVidItem.file_url : '',
            order: Number(existingMeta.order || fallback.order || 1),
            is_active: existingMeta.is_active !== false,
            media
        };

        fs.writeFileSync(eventFile, JSON.stringify(categoryObj, null, 2), 'utf8');
        compiledEvents.push(categoryObj);
        console.log(`✔ Synced events/${slug}.json: ${media.length} media items`);
    });

    compiledEvents.sort((a, b) => (Number(a.order) || 1) - (Number(b.order) || 1));
    fs.writeFileSync(
        path.join(dataDir, 'events.json'),
        JSON.stringify({ categories: compiledEvents, events: compiledEvents }, null, 2),
        'utf8'
    );
    console.log(`✔ Synced data/events.json (${compiledEvents.length} event categories)`);

    // 3. Sync Special Deals -> data/deals.json
    const liveDeals = await fetchFirestoreCollection('deals');
    if (liveDeals.length > 0) {
        liveDeals.sort((a, b) => (Number(a.order) || 99) - (Number(b.order) || 99));
        fs.writeFileSync(path.join(dataDir, 'deals.json'), JSON.stringify({ deals: liveDeals }, null, 2), 'utf8');
        console.log(`✔ Synced data/deals.json: ${liveDeals.length} deals`);
    }

    console.log('\nAll product, event, and deal JSON files successfully synced with live Firestore!');
}

sync().catch(err => {
    console.warn('Sync skipped or failed (offline/sandbox):', err.message);
});
