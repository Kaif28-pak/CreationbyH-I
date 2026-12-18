/**
 * Creations by H&I - Products Manager Script
 * Handles Authentication, Cloud Firestore CRUD & Cloudinary uploads
 */

document.addEventListener('DOMContentLoaded', async () => {
    // Auth DOM Elements
    const authModal = document.getElementById('auth-modal');
    const authForm = document.getElementById('auth-form');
    const authEmail = document.getElementById('auth-email');
    const authPassword = document.getElementById('auth-password');
    const authError = document.getElementById('auth-error');
    const authTitle = document.getElementById('auth-title');
    const authSubtitle = document.getElementById('auth-subtitle');
    const authSubmitBtn = document.getElementById('auth-submit-btn');
    const authToggleBtn = document.getElementById('auth-toggle-btn');
    const authTogglePrompt = document.getElementById('auth-toggle-prompt');
    const userProfileBadge = document.getElementById('user-profile-badge');
    const userEmailDisplay = document.getElementById('user-email-display');
    const logoutBtn = document.getElementById('logout-btn');

    // Panel DOM Elements
    const statusBadge = document.getElementById('firebase-status');
    const productForm = document.getElementById('product-form');
    const formHeading = document.getElementById('form-heading');
    const editDocIdInput = document.getElementById('edit-doc-id');
    const cancelBtn = document.getElementById('cancel-btn');
    const saveBtn = document.getElementById('save-btn');
    const productListEl = document.getElementById('product-list');
    const filterCategory = document.getElementById('filter-category');
    const productCountEl = document.getElementById('product-count');

    // Form inputs
    const prodCategory = document.getElementById('prod-category');
    const prodTitle = document.getElementById('prod-title');
    const prodPrice = document.getElementById('prod-price');
    const prodDesc = document.getElementById('prod-desc');
    const prodImage = document.getElementById('prod-image');
    const prodVideo = document.getElementById('prod-video');
    const prodOrder = document.getElementById('prod-order');
    const prodFeatured = document.getElementById('prod-featured');
    const prodActive = document.getElementById('prod-active');

    // Counters
    const titleCounter = document.getElementById('title-counter');
    const descCounter = document.getElementById('desc-counter');

    // Cloudinary Upload Widget Elements
    const uploadImageBtn = document.getElementById('upload-image-btn');
    const uploadVideoBtn = document.getElementById('upload-video-btn');
    const imagePreview = document.getElementById('image-preview');
    const imagePreviewThumb = document.getElementById('image-preview-thumb');

    const CATEGORIES = [
        'baskets', 'flower_bouquets', 'cakes', 'balloon_boxes',
        'crates', 'frames', 'customized_items', 'trousseau_packing',
        'bridal-shower', 'wedding-home-decor', 'wedding-event', 'birthday-event', 'aqeeqah-decor'
    ];

    let cachedProducts = [];
    let isSignUpMode = false;

    // =========================================================================
    // 1. FIREBASE AUTHENTICATION LOGIC
    // =========================================================================

    if (authToggleBtn) {
        authToggleBtn.addEventListener('click', () => {
            isSignUpMode = !isSignUpMode;
            authError.style.display = 'none';
            if (isSignUpMode) {
                authSubtitle.textContent = 'Create New Admin Account';
                authSubmitBtn.textContent = 'Register Admin Account';
                authTogglePrompt.textContent = 'Already have an account?';
                authToggleBtn.textContent = 'Sign In';
            } else {
                authSubtitle.textContent = 'Admin Portal Sign In';
                authSubmitBtn.textContent = 'Sign In';
                authTogglePrompt.textContent = 'First time setting up?';
                authToggleBtn.textContent = 'Create Admin Account';
            }
        });
    }

    if (authForm) {
        authForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const email = authEmail.value.trim();
            const password = authPassword.value;
            authError.style.display = 'none';
            authSubmitBtn.disabled = true;
            authSubmitBtn.textContent = 'Authenticating...';

            try {
                if (isSignUpMode) {
                    await firebase.auth().createUserWithEmailAndPassword(email, password);
                } else {
                    await firebase.auth().signInWithEmailAndPassword(email, password);
                }
            } catch (err) {
                authError.style.display = 'block';
                let friendlyMsg = err.message;
                if (err.code === 'auth/user-not-found' || err.code === 'auth/wrong-password' || err.code === 'auth/invalid-credential') {
                    friendlyMsg = 'Invalid email or password. If this is your first time, click "Create Admin Account" below.';
                } else if (err.code === 'auth/operation-not-allowed') {
                    friendlyMsg = 'Email/Password sign-in is not enabled in Firebase Console yet. Please enable it under Authentication > Sign-in method.';
                }
                authError.textContent = friendlyMsg;
            } finally {
                authSubmitBtn.disabled = false;
                authSubmitBtn.textContent = isSignUpMode ? 'Register Admin Account' : 'Sign In';
            }
        });
    }

    if (logoutBtn) {
        logoutBtn.addEventListener('click', async () => {
            if (confirm('Are you sure you want to sign out?')) {
                await firebase.auth().signOut();
            }
        });
    }

    // Monitor Firebase Auth State
    if (typeof firebase !== 'undefined' && firebase.auth) {
        firebase.auth().onAuthStateChanged(user => {
            if (user) {
                if (authModal) authModal.style.display = 'none';
                if (userProfileBadge) userProfileBadge.style.display = 'inline-flex';
                if (userEmailDisplay) userEmailDisplay.textContent = user.email;
                checkStatus();
                loadAllProducts();
            } else {
                if (authModal) authModal.style.display = 'flex';
                if (userProfileBadge) userProfileBadge.style.display = 'none';
            }
        });
    }

    // =========================================================================
    // 2. COUNTERS & CLOUDINARY UPLOADERS
    // =========================================================================

    prodTitle.addEventListener('input', () => {
        titleCounter.textContent = `${prodTitle.value.length} / 60`;
    });

    prodDesc.addEventListener('input', () => {
        const text = prodDesc.value.trim();
        const words = text ? text.split(/\s+/).length : 0;
        descCounter.textContent = `${words} words (target: 20-25)`;
        if (words >= 20 && words <= 25) {
            descCounter.style.color = 'var(--success)';
            descCounter.style.fontWeight = 'bold';
        } else if (words > 25) {
            descCounter.style.color = 'var(--danger)';
            descCounter.style.fontWeight = 'normal';
        } else {
            descCounter.style.color = 'var(--text-muted)';
            descCounter.style.fontWeight = 'normal';
        }
    });

    function slugifyTitle(title) {
        if (!title || typeof title !== 'string') return '';
        return title
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/(^-|-$)/g, '')
            .slice(0, 80);
    }

    // Auto SEO Cloudinary public_id converter via Cloudinary REST API
    async function ensureSeoCloudinaryUrl(rawUrl, title, resourceType = 'image') {
        if (!rawUrl || typeof rawUrl !== 'string') return rawUrl;
        const slug = slugifyTitle(title);
        if (!slug || !rawUrl.includes('res.cloudinary.com')) return rawUrl;

        const currentFilename = rawUrl.split('/').pop().replace(/\.[^/.]+$/, '');
        if (currentFilename === slug) return rawUrl;

        try {
            const res = await fetch(`https://api.cloudinary.com/v1_1/djjvgubrk/${resourceType}/upload`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    file: rawUrl,
                    upload_preset: 'ml_default',
                    public_id: slug
                })
            });
            if (res.ok) {
                const data = await res.json();
                if (data && data.secure_url) {
                    console.log(`[Cloudinary SEO] Successfully converted "${currentFilename}" -> "${slug}"`);
                    return data.secure_url;
                }
            }
        } catch (err) {
            console.warn('[Cloudinary SEO] Conversion failed, retaining original URL:', err);
        }
        return rawUrl;
    }

    if (uploadImageBtn) {
        uploadImageBtn.addEventListener('click', () => {
            if (!window.cloudinary) {
                alert('Cloudinary is loading. Please check your internet connection.');
                return;
            }

            const currentTitle = prodTitle.value.trim();
            if (!currentTitle) {
                alert('⚠️ Pehle "Product Title" likhein taake Cloudinary par photo ka naam SEO Title ke mutabiq save ho sakay!');
                prodTitle.focus();
                return;
            }

            const seoSlug = slugifyTitle(currentTitle);
            const widgetOptions = {
                cloudName: 'djjvgubrk',
                uploadPreset: 'ml_default',
                sources: ['local', 'camera', 'url'],
                multiple: false,
                resourceType: 'image',
                clientAllowedFormats: ['webp', 'jpg', 'jpeg', 'png']
            };

            if (seoSlug) {
                widgetOptions.publicId = seoSlug;
            }

            window.cloudinary.openUploadWidget(widgetOptions, async (error, result) => {
                if (!error && result && result.event === 'success') {
                    let finalUrl = result.info.secure_url;
                    uploadImageBtn.disabled = true;
                    uploadImageBtn.textContent = 'Optimizing SEO filename...';
                    try {
                        finalUrl = await ensureSeoCloudinaryUrl(finalUrl, currentTitle, 'image');
                    } catch (e) {
                        console.warn(e);
                    } finally {
                        uploadImageBtn.disabled = false;
                        uploadImageBtn.textContent = '📸 Upload Image';
                    }

                    prodImage.value = finalUrl;
                    if (imagePreview && imagePreviewThumb) {
                        imagePreviewThumb.src = finalUrl;
                        imagePreview.style.display = 'block';
                    }
                    alert(`✔ Photo uploaded with SEO filename:\n${finalUrl.split('/').pop()}`);
                }
            });
        });
    }

    if (uploadVideoBtn) {
        uploadVideoBtn.addEventListener('click', () => {
            if (!window.cloudinary) {
                alert('Cloudinary is loading. Please check your internet connection.');
                return;
            }

            const currentTitle = prodTitle.value.trim();
            if (!currentTitle) {
                alert('⚠️ Pehle "Product Title" likhein taake Cloudinary par video reel ka naam SEO Title ke mutabiq save ho sakay!');
                prodTitle.focus();
                return;
            }

            const seoSlug = `${slugifyTitle(currentTitle)}-reel`;
            const widgetOptions = {
                cloudName: 'djjvgubrk',
                uploadPreset: 'ml_default',
                sources: ['local', 'camera', 'url'],
                multiple: false,
                resourceType: 'video',
                clientAllowedFormats: ['mp4', 'mov']
            };

            if (seoSlug) {
                widgetOptions.publicId = seoSlug;
            }

            window.cloudinary.openUploadWidget(widgetOptions, async (error, result) => {
                if (!error && result && result.event === 'success') {
                    let finalUrl = result.info.secure_url;
                    uploadVideoBtn.disabled = true;
                    uploadVideoBtn.textContent = 'Optimizing SEO filename...';
                    try {
                        finalUrl = await ensureSeoCloudinaryUrl(finalUrl, `${currentTitle}-reel`, 'video');
                    } catch (e) {
                        console.warn(e);
                    } finally {
                        uploadVideoBtn.disabled = false;
                        uploadVideoBtn.textContent = '🎬 Upload Reel';
                    }

                    prodVideo.value = finalUrl;
                    alert(`✔ Video reel uploaded with SEO filename:\n${finalUrl.split('/').pop()}`);
                }
            });
        });
    }

    // Check Firebase Status
    function checkStatus() {
        if (window.CreationsFirebase && window.CreationsFirebase.isConfigured()) {
            statusBadge.className = 'status-badge status-connected';
            statusBadge.innerHTML = '🟢 Firebase Firestore Connected';
            return true;
        } else {
            statusBadge.className = 'status-badge status-pending';
            statusBadge.innerHTML = '⚠️ Firebase Pending (js/firebase-config.js)';
            return false;
        }
    }

    checkStatus();

    // =========================================================================
    // 3. PRODUCT CATALOG DATA LOADING
    // =========================================================================

    async function loadAllProducts() {
        productListEl.innerHTML = '<div style="text-align: center; padding: 30px;">Loading catalog...</div>';
        cachedProducts = [];

        if (window.CreationsFirebase && window.CreationsFirebase.isConfigured()) {
            try {
                const db = window.CreationsFirebase.getDb();
                const snapshot = await db.collection('products').get();
                snapshot.forEach(doc => {
                    cachedProducts.push({ id: doc.id, ...doc.data() });
                });
            } catch (err) {
                console.error('Error reading from Firestore:', err);
            }
        }

        renderFilteredList();
    }

    function renderFilteredList() {
        const selected = filterCategory.value;
        const filtered = selected === 'all' 
            ? cachedProducts 
            : cachedProducts.filter(p => p.category === selected);

        productCountEl.textContent = `${filtered.length} products`;
        productListEl.innerHTML = '';

        if (filtered.length === 0) {
            productListEl.innerHTML = `
                <div style="text-align: center; padding: 40px; color: var(--text-muted);">
                    No products found for this category.
                </div>
            `;
            return;
        }

        filtered.forEach(p => {
            const row = document.createElement('div');
            row.className = 'product-row';

            const fallbackImg = '/assets/images/category-flower-bouquet.jpg';
            const videoThumb = (p.video && typeof p.video === 'string' && p.video.includes('res.cloudinary.com'))
                ? p.video.replace(/\.(mp4|mov|webm|mkv)(\?.*)?$/i, '.jpg')
                : '';
            const imgSrc = p.image || videoThumb || fallbackImg;
            const priceText = p.price ? `Rs. ${Number(p.price).toLocaleString()}` : 'Price on Inquiry';
            const featuredTag = p.featured ? '<span style="color: #c48b9f; font-weight: 600;">★ Best Seller</span>' : '';
            const statusTag = p.active === false ? '<span style="color: var(--danger);">[Inactive]</span>' : '<span style="color: var(--success);">[Active]</span>';

            row.innerHTML = `
                <img src="${imgSrc}" class="product-thumb" alt="${p.title}" onerror="this.src='${fallbackImg}'">
                <div class="product-info">
                    <div class="product-row-title">${p.title || 'Untitled'}</div>
                    <div class="product-row-desc">${p.description || p.shortDescription || 'No description provided.'}</div>
                    <div class="product-row-meta">
                        <span>Category: <strong>${p.category}</strong></span>
                        <span>${priceText}</span>
                        ${featuredTag}
                        ${statusTag}
                    </div>
                </div>
                <div class="product-actions">
                    <button class="btn btn-edit" data-id="${p.id}">Edit</button>
                    <button class="btn btn-danger" data-id="${p.id}">Delete</button>
                </div>
            `;

            row.querySelector('.btn-edit').addEventListener('click', () => editProduct(p));
            row.querySelector('.btn-danger').addEventListener('click', () => deleteProduct(p.id, p.title));

            productListEl.appendChild(row);
        });
    }

    filterCategory.addEventListener('change', renderFilteredList);

    // Export Offline JSON Backup
    const exportBtn = document.getElementById('export-backup-btn');
    if (exportBtn) {
        exportBtn.addEventListener('click', () => {
            if (!cachedProducts || cachedProducts.length === 0) {
                alert('No products loaded yet to export.');
                return;
            }
            const blob = new Blob([JSON.stringify({ products: cachedProducts }, null, 2)], { type: 'application/json' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `products-backup-${new Date().toISOString().slice(0, 10)}.json`;
            a.click();
            URL.revokeObjectURL(url);
        });
    }

    // =========================================================================
    // 4. FORM CRUD HANDLERS
    // =========================================================================

    function editProduct(p) {
        editDocIdInput.value = p.id;
        prodCategory.value = p.category || 'baskets';
        prodTitle.value = p.title || '';
        prodPrice.value = p.price || '';
        prodDesc.value = p.description || p.shortDescription || '';
        prodImage.value = p.image || '';
        prodVideo.value = p.video || '';
        prodOrder.value = p.order || 1;
        prodFeatured.checked = !!p.featured;
        prodActive.checked = p.active !== false;

        titleCounter.textContent = `${prodTitle.value.length} / 60`;
        const words = prodDesc.value.trim().split(/\s+/).length;
        descCounter.textContent = `${words} words (target: 20-25)`;

        if (p.image && imagePreview && imagePreviewThumb) {
            imagePreviewThumb.src = p.image;
            imagePreview.style.display = 'block';
        } else if (imagePreview) {
            imagePreview.style.display = 'none';
        }

        formHeading.textContent = `Edit: ${p.title}`;
        saveBtn.textContent = '💾 Update Product';
        cancelBtn.style.display = 'inline-flex';

        window.scrollTo({ top: 0, behavior: 'smooth' });
    }

    cancelBtn.addEventListener('click', () => {
        resetForm();
    });

    function resetForm() {
        productForm.reset();
        editDocIdInput.value = '';
        formHeading.textContent = 'Add New Product';
        saveBtn.textContent = '💾 Save Product';
        cancelBtn.style.display = 'none';
        titleCounter.textContent = '0 / 60';
        descCounter.textContent = '0 words (target: 20-25)';
        prodActive.checked = true;
        if (imagePreview) imagePreview.style.display = 'none';
    }

    // Save Product
    productForm.addEventListener('submit', async (e) => {
        e.preventDefault();

        const user = firebase.auth().currentUser;
        if (!user) {
            alert('Security Error: You must be logged in as an Admin to save products.');
            return;
        }

        if (!window.CreationsFirebase || !window.CreationsFirebase.isConfigured()) {
            alert('Firebase credentials not set in js/firebase-config.js yet!');
            return;
        }

        const db = window.CreationsFirebase.getDb();
        const docId = editDocIdInput.value.trim();

        const productData = {
            category: prodCategory.value,
            title: prodTitle.value.trim(),
            price: prodPrice.value ? Number(prodPrice.value) : null,
            description: prodDesc.value.trim(),
            shortDescription: prodDesc.value.trim(),
            image: prodImage.value.trim(),
            video: prodVideo.value.trim(),
            order: Number(prodOrder.value) || 1,
            featured: prodFeatured.checked,
            active: prodActive.checked,
            updatedAt: new Date().toISOString()
        };

        saveBtn.disabled = true;
        saveBtn.textContent = 'Optimizing SEO URLs...';

        try {
            // Auto-guarantee SEO-friendly Cloudinary URLs matching product title
            if (productData.image && productData.title) {
                productData.image = await ensureSeoCloudinaryUrl(productData.image, productData.title, 'image');
                prodImage.value = productData.image;
            }
            if (productData.video && productData.title) {
                productData.video = await ensureSeoCloudinaryUrl(productData.video, `${productData.title}-reel`, 'video');
                prodVideo.value = productData.video;
            }

            saveBtn.textContent = 'Saving to Firestore...';

            if (docId && !docId.startsWith('local_')) {
                await db.collection('products').doc(docId).set(productData, { merge: true });
                alert(`Product "${productData.title}" updated successfully in Firestore!`);
            } else {
                const newDocRef = await db.collection('products').add(productData);
                alert(`Product "${productData.title}" added successfully! Doc ID: ${newDocRef.id}`);
            }

            resetForm();
            await loadAllProducts();
        } catch (err) {
            console.error('Error saving product:', err);
            alert(`Error saving to Firebase: ${err.message}`);
        } finally {
            saveBtn.disabled = false;
        }
    });

    // Delete Product
    async function deleteProduct(id, title) {
        const user = firebase.auth().currentUser;
        if (!user) {
            alert('Security Error: You must be logged in to delete products.');
            return;
        }

        if (!confirm(`Are you sure you want to delete "${title}"?`)) return;



        try {
            const db = window.CreationsFirebase.getDb();
            await db.collection('products').doc(id).delete();
            alert(`Product "${title}" deleted from Firestore.`);
            await loadAllProducts();
        } catch (err) {
            alert(`Delete failed: ${err.message}`);
        }
    }

    // =========================================================================
    // 5. TABS SWITCHING (PRODUCTS vs DEALS)
    // =========================================================================
    const tabBtnProducts = document.getElementById('tab-btn-products');
    const tabBtnDeals = document.getElementById('tab-btn-deals');
    const productsTabContent = document.getElementById('products-tab-content');
    const dealsTabContent = document.getElementById('deals-tab-content');

    if (tabBtnProducts && tabBtnDeals) {
        tabBtnProducts.addEventListener('click', () => {
            tabBtnProducts.classList.add('active');
            tabBtnDeals.classList.remove('active');
            if (productsTabContent) productsTabContent.style.display = 'grid';
            if (dealsTabContent) dealsTabContent.style.display = 'none';
        });

        tabBtnDeals.addEventListener('click', () => {
            tabBtnDeals.classList.add('active');
            tabBtnProducts.classList.remove('active');
            if (productsTabContent) productsTabContent.style.display = 'none';
            if (dealsTabContent) dealsTabContent.style.display = 'grid';
            loadAllDeals();
        });
    }

    // =========================================================================
    // 6. DEALS MANAGER CRUD & CLOUDINARY
    // =========================================================================
    const dealForm = document.getElementById('deal-form');
    const dealFormHeading = document.getElementById('deal-form-heading');
    const editDealId = document.getElementById('edit-deal-id');
    const dealType = document.getElementById('deal-type');
    const dealTitle = document.getElementById('deal-title');
    const dealRibbon = document.getElementById('deal-ribbon');
    const dealSlot = document.getElementById('deal-slot');
    const dealCategory = document.getElementById('deal-category');
    const dealOldPrice = document.getElementById('deal-old-price');
    const dealNewPrice = document.getElementById('deal-new-price');
    const dealSaveAmount = document.getElementById('deal-save-amount');
    const dealPricingFields = document.getElementById('deal-pricing-fields');
    const dealImage = document.getElementById('deal-image');
    const dealImageGroup = document.getElementById('deal-image-group');
    const uploadDealImageBtn = document.getElementById('upload-deal-image-btn');
    const dealDesc = document.getElementById('deal-desc');
    const dealItems = document.getElementById('deal-items');
    const dealTeaserTime = document.getElementById('deal-teaser-time');
    const dealTeaserTimeGroup = document.getElementById('deal-teaser-time-group');
    const dealWaMsg = document.getElementById('deal-wa-msg');
    const dealActive = document.getElementById('deal-active');
    const saveDealBtn = document.getElementById('save-deal-btn');
    const cancelDealBtn = document.getElementById('cancel-deal-btn');
    const dealsListEl = document.getElementById('deals-list');
    const exportDealsBackupBtn = document.getElementById('export-deals-backup-btn');

    let cachedDeals = [];

    // Toggle fields based on type
    if (dealType) {
        dealType.addEventListener('change', () => {
            const isTeaser = dealType.value === 'teaser';
            if (dealPricingFields) dealPricingFields.style.display = isTeaser ? 'none' : 'grid';
            if (dealImageGroup) dealImageGroup.style.display = isTeaser ? 'none' : 'block';
            if (dealTeaserTimeGroup) dealTeaserTimeGroup.style.display = isTeaser ? 'block' : 'none';
        });
    }

    // Cloudinary upload for deal image
    if (uploadDealImageBtn) {
        uploadDealImageBtn.addEventListener('click', () => {
            if (!window.cloudinary) {
                alert('Cloudinary is loading. Please check internet connection.');
                return;
            }

            const currentTitle = dealTitle.value.trim();
            if (!currentTitle) {
                alert('⚠️ Pehle "Deal Title" likhein taake Cloudinary par photo ka naam SEO Title ke mutabiq save ho sakay!');
                dealTitle.focus();
                return;
            }

            const seoSlug = `deal-${slugifyTitle(currentTitle)}`;
            const widgetOptions = {
                cloudName: 'djjvgubrk',
                uploadPreset: 'ml_default',
                sources: ['local', 'camera', 'url'],
                multiple: false,
                resourceType: 'image',
                clientAllowedFormats: ['png', 'jpeg', 'jpg', 'webp'],
                maxFileSize: 10000000
            };

            if (seoSlug) {
                widgetOptions.publicId = seoSlug;
            }

            window.cloudinary.openUploadWidget(widgetOptions, async (error, result) => {
                if (!error && result && result.event === 'success') {
                    let finalUrl = result.info.secure_url;
                    uploadDealImageBtn.disabled = true;
                    uploadDealImageBtn.textContent = 'Optimizing SEO filename...';
                    try {
                        finalUrl = await ensureSeoCloudinaryUrl(finalUrl, `deal-${currentTitle}`, 'image');
                    } catch (e) {
                        console.warn(e);
                    } finally {
                        uploadDealImageBtn.disabled = false;
                        uploadDealImageBtn.textContent = '📸 Upload Deal Photo';
                    }
                    dealImage.value = finalUrl;
                    alert(`✔ Deal photo uploaded with SEO filename:\n${finalUrl.split('/').pop()}`);
                }
            });
        });
    }

    async function loadAllDeals() {
        if (!dealsListEl) return;
        dealsListEl.innerHTML = '<div style="text-align: center; padding: 30px;">Loading deals...</div>';
        cachedDeals = [];

        if (window.CreationsFirebase && window.CreationsFirebase.isConfigured()) {
            try {
                const db = window.CreationsFirebase.getDb();
                const snapshot = await db.collection('deals').get();
                snapshot.forEach(doc => {
                    cachedDeals.push({ id: doc.id, ...doc.data() });
                });
            } catch (err) {
                console.error('Error reading deals from Firestore:', err);
            }
        }

        // If no deals in Firestore yet, fetch default template from data/deals.json
        if (cachedDeals.length === 0) {
            try {
                const res = await fetch(`data/deals.json?t=${Date.now()}`);
                if (res.ok) {
                    const data = await res.json();
                    cachedDeals = data.deals || [];
                }
            } catch (e) {}
        }

        renderDealsList();
    }

    function renderDealsList() {
        if (!dealsListEl) return;
        dealsListEl.innerHTML = '';

        if (cachedDeals.length === 0) {
            dealsListEl.innerHTML = '<div style="text-align: center; padding: 40px; color: var(--text-muted);">No deals found. Fill the form to create your first deal!</div>';
            return;
        }

        cachedDeals.sort((a, b) => (Number(a.order) || 99) - (Number(b.order) || 99));

        cachedDeals.forEach(d => {
            const row = document.createElement('div');
            row.className = 'product-row';

            const isTeaser = d.type === 'teaser';
            const fallbackImg = '/assets/images/category-flower-bouquet.jpg';
            const imgSrc = isTeaser ? '' : (d.image || fallbackImg);
            const priceText = isTeaser ? 'Coming Soon Drop' : (d.newPrice ? `Rs. ${Number(d.newPrice).toLocaleString()}` : 'Price on Inquiry');
            const ribbonTag = d.ribbon ? `<span style="background: #fce8ee; color: #8b3a58; padding: 2px 8px; border-radius: 12px; font-size: 0.75rem; font-weight: 700;">${d.ribbon}</span>` : '';
            const statusTag = d.active === false ? '<span style="color: var(--danger);">[Inactive]</span>' : '<span style="color: var(--success);">[Active]</span>';

            const mediaHtml = isTeaser 
                ? `<div style="width: 70px; height: 70px; background: #fdf0f4; border-radius: 8px; display: flex; align-items: center; justify-content: center; font-size: 1.8rem;">🎁</div>`
                : `<img src="${imgSrc}" class="product-thumb" alt="${d.title}" onerror="this.src='${fallbackImg}'">`;

            row.innerHTML = `
                ${mediaHtml}
                <div class="product-info">
                    <div class="product-row-title">${d.title || 'Untitled Deal'}</div>
                    <div class="product-row-desc">${d.description || 'No description provided.'}</div>
                    <div class="product-row-meta">
                        <span>Type: <strong>${d.type || 'active'}</strong></span>
                        <span>${priceText}</span>
                        ${ribbonTag}
                        ${statusTag}
                    </div>
                </div>
                <div class="product-actions">
                    <button class="btn btn-edit edit-deal-btn" data-id="${d.id}">Edit</button>
                    <button class="btn btn-danger delete-deal-btn" data-id="${d.id}">Delete</button>
                </div>
            `;

            row.querySelector('.edit-deal-btn').addEventListener('click', () => editDeal(d));
            row.querySelector('.delete-deal-btn').addEventListener('click', () => deleteDeal(d.id, d.title));

            dealsListEl.appendChild(row);
        });
    }

    function editDeal(d) {
        editDealId.value = d.id;
        dealType.value = d.type || 'active';
        dealType.dispatchEvent(new Event('change'));

        dealTitle.value = d.title || '';
        dealRibbon.value = d.ribbon || '';
        dealSlot.value = d.slotTag || '';
        dealCategory.value = d.category || '';
        dealOldPrice.value = d.oldPrice || '';
        dealNewPrice.value = d.newPrice || '';
        dealSaveAmount.value = d.saveAmount || '';
        dealImage.value = d.image || '';
        dealDesc.value = d.description || '';
        dealItems.value = Array.isArray(d.items) ? d.items.join('\n') : (d.items || '');
        dealTeaserTime.value = d.teaserDropTime || '';
        dealWaMsg.value = d.waMessage || '';
        dealActive.checked = d.active !== false;

        dealFormHeading.textContent = `Edit Deal: ${d.title}`;
        saveDealBtn.textContent = '💾 Update Deal';
        if (cancelDealBtn) cancelDealBtn.style.display = 'inline-flex';

        window.scrollTo({ top: 0, behavior: 'smooth' });
    }

    function resetDealForm() {
        if (!dealForm) return;
        dealForm.reset();
        editDealId.value = '';
        dealFormHeading.textContent = 'Add / Edit Special Deal';
        saveDealBtn.textContent = '💾 Save Deal';
        if (cancelDealBtn) cancelDealBtn.style.display = 'none';
        dealActive.checked = true;
        if (dealType) dealType.dispatchEvent(new Event('change'));
    }

    if (cancelDealBtn) {
        cancelDealBtn.addEventListener('click', resetDealForm);
    }

    if (dealForm) {
        dealForm.addEventListener('submit', async (e) => {
            e.preventDefault();

            const user = firebase.auth().currentUser;
            if (!user) {
                alert('Security Error: You must be signed in as Admin to save deals.');
                return;
            }

            if (!window.CreationsFirebase || !window.CreationsFirebase.isConfigured()) {
                alert('Firebase credentials not configured.');
                return;
            }

            saveDealBtn.disabled = true;
            saveDealBtn.textContent = 'Optimizing Deal SEO URL...';

            try {
                const db = window.CreationsFirebase.getDb();
                const docId = editDealId.value.trim();

                const itemsArr = dealItems.value
                    .split('\n')
                    .map(it => it.trim())
                    .filter(it => it.length > 0);

                const dealData = {
                    type: dealType.value,
                    title: dealTitle.value.trim(),
                    ribbon: dealRibbon.value.trim(),
                    slotTag: dealSlot.value.trim(),
                    category: dealCategory.value.trim(),
                    oldPrice: dealOldPrice.value ? Number(dealOldPrice.value) : null,
                    newPrice: dealNewPrice.value ? Number(dealNewPrice.value) : null,
                    saveAmount: dealSaveAmount.value.trim(),
                    image: dealImage.value.trim(),
                    description: dealDesc.value.trim(),
                    items: itemsArr,
                    teaserIcon: '🎁',
                    teaserDropTime: dealTeaserTime.value.trim(),
                    waMessage: dealWaMsg.value.trim(),
                    active: dealActive.checked,
                    updatedAt: new Date().toISOString()
                };

                // Auto-guarantee SEO-friendly Cloudinary URL for deal image
                if (dealData.image && dealData.title) {
                    dealData.image = await ensureSeoCloudinaryUrl(dealData.image, `deal-${dealData.title}`, 'image');
                    dealImage.value = dealData.image;
                }

                saveDealBtn.textContent = 'Saving Deal to Firestore...';

                if (docId && !docId.startsWith('local_')) {
                    await db.collection('deals').doc(docId).set(dealData, { merge: true });
                    alert(`Deal "${dealData.title}" updated successfully in Firestore!`);
                } else {
                    const newDoc = await db.collection('deals').add(dealData);
                    alert(`Deal "${dealData.title}" added successfully! ID: ${newDoc.id}`);
                }

                resetDealForm();
                await loadAllDeals();
            } catch (err) {
                console.error('Error saving deal:', err);
                alert(`Error saving deal: ${err.message}`);
            } finally {
                saveDealBtn.disabled = false;
            }
        });
    }

    async function deleteDeal(id, title) {
        const user = firebase.auth().currentUser;
        if (!user) {
            alert('Security Error: You must be signed in to delete deals.');
            return;
        }

        if (!confirm(`Are you sure you want to delete deal "${title}"?`)) return;

        try {
            const db = window.CreationsFirebase.getDb();
            await db.collection('deals').doc(id).delete();
            alert(`Deal "${title}" deleted from Firestore.`);
            await loadAllDeals();
        } catch (err) {
            alert(`Delete failed: ${err.message}`);
        }
    }

    if (exportDealsBackupBtn) {
        exportDealsBackupBtn.addEventListener('click', () => {
            if (!cachedDeals || cachedDeals.length === 0) {
                alert('No deals loaded to export.');
                return;
            }
            const blob = new Blob([JSON.stringify({ deals: cachedDeals }, null, 2)], { type: 'application/json' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `deals-backup-${new Date().toISOString().slice(0, 10)}.json`;
            a.click();
            URL.revokeObjectURL(url);
        });
    }
});
