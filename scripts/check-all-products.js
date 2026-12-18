const https = require('https');

const url = 'https://firestore.googleapis.com/v1/projects/creationbyhandi/databases/(default)/documents/products?pageSize=300';
https.get(url, (res) => {
  let data = '';
  res.on('data', chunk => data += chunk);
  res.on('end', () => {
    try {
      const parsed = JSON.parse(data);
      console.log('Total products in Firestore:', parsed.documents ? parsed.documents.length : 0);
      if (parsed.documents) {
        parsed.documents.forEach((doc, idx) => {
          const id = doc.name.split('/').pop();
          const f = doc.fields || {};
          const title = f.title ? f.title.stringValue : 'NO_TITLE';
          const img = f.image ? f.image.stringValue : '';
          const vid = f.video ? f.video.stringValue : '';
          const cat = f.category ? f.category.stringValue : '';
          console.log(`[${idx + 1}] ID: ${id} | Cat: ${cat} | Title: ${title}`);
          console.log(`    Img: ${img}`);
          if (vid) console.log(`    Vid: ${vid}`);
        });
      }
    } catch (e) {
      console.error(e);
    }
  });
}).on('error', console.error);
