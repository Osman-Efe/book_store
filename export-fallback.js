const fs = require('fs');
const path = require('path');

const BASE = 'http://localhost:' + (process.env.PORT || 3000);

async function getJson(url) {
    const res = await fetch(url);
    if (!res.ok) throw new Error(url + '-> HTTP' + res.status);
    return res.json();
}

(async () => {
    const [categories, books] = await Promise.all([
        getJson(BASE + '/api/categories'),
        getJson(BASE + '/api/books')
    ]);

    const file = path.join(__dirname, 'JS', 'fallback-data.js');
    const content =
        '// Otomatik üretildi: node export-fallback.js. Elle düzenleme.\n' +
        'window.FALLBACK_DATA=' + JSON.stringify({ categories, books }) + ';\n';
    fs.writeFileSync(file, content, 'utf8');
    console.log(`Yazıldı: ${file} (${categories.length} kategori, ${books.length} kitap)`);

})().catch(err => {
    console.error('Hata (sunucu açık mı?):', err.message);
    process.exit(1);
});