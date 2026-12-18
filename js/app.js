/**
 * Creations by H&I - Main Application Script
 * Dynamic content loader for Services, Featured Products & Event Planner
 */

document.addEventListener('DOMContentLoaded', async () => {
    // DOM Element References
    const servicesGrid = document.getElementById('services-grid');
    const featuredGrid = document.getElementById('featured-grid');
    const eventPlannerGrid = document.getElementById('event-planner-grid');

    // Lightbox Modal Elements
    const lightboxModal = document.getElementById('lightbox-modal');
    const lightboxClose = document.getElementById('lightbox-close');
    const lightboxPrev = document.getElementById('lightbox-prev');
    const lightboxNext = document.getElementById('lightbox-next');
    const lightboxContent = document.getElementById('lightbox-content');
    const lightboxCaption = document.getElementById('lightbox-caption');

    let currentPlaylist = [];
    let currentPlaylistIndex = 0;

    // Contact WhatsApp Phone
    const WA_PHONE = '923096708144';

    // Global Conversion Tracker
    window.trackWhatsAppConversion = function(label = 'General Order') {
        try {
            if (typeof gtag === 'function') {
                gtag('event', 'generate_lead', {
                    event_category: 'WhatsApp Order',
                    event_label: label
                });
            }
            if (typeof fbq === 'function') {
                fbq('track', 'Contact', {
                    content_name: label
                });
            }
        } catch (e) {
            console.debug('Analytics tracker error:', e);
        }
    };

    // Attach tracking to all WhatsApp links
    document.querySelectorAll('a[href*="wa.me"]').forEach(link => {
        link.addEventListener('click', () => {
            const label = link.getAttribute('aria-label') || link.innerText || 'WhatsApp Click';
            window.trackWhatsAppConversion(label.trim());
        });
    });

    function renderActiveLightboxItem() {
        if (!lightboxContent || currentPlaylist.length === 0) return;
        const item = currentPlaylist[currentPlaylistIndex];
        lightboxContent.innerHTML = '';

        if (item.type === 'video') {
            const video = document.createElement('video');
            video.src = item.src;
            video.controls = true;
            video.autoplay = true;
            video.playsinline = true;
            video.muted = false;
            video.style.maxWidth = '100%';
            video.style.maxHeight = '85vh';
            video.style.borderRadius = '12px';
            lightboxContent.appendChild(video);
            video.play().catch((err) => {
                if (err && err.name === 'NotAllowedError') {
                    video.muted = true;
                    video.play().catch(() => {});
                }
            });
        } else {
            const img = document.createElement('img');
            img.src = item.src;
            img.alt = item.alt || 'Event Media';
            lightboxContent.appendChild(img);
        }

        if (lightboxCaption) {
            if (currentPlaylist.length > 1) {
                lightboxCaption.innerHTML = `<span class="lightbox-counter">🎬 ${currentPlaylistIndex + 1} of ${currentPlaylist.length}</span> <span class="lightbox-item-title">${item.title || item.alt || ''}</span>`;
                lightboxCaption.style.display = 'block';
            } else if (item.title || item.alt) {
                lightboxCaption.innerHTML = `<span class="lightbox-item-title">${item.title || item.alt}</span>`;
                lightboxCaption.style.display = 'block';
            } else {
                lightboxCaption.style.display = 'none';
            }
        }

        if (lightboxPrev && lightboxNext) {
            if (currentPlaylist.length > 1) {
                lightboxPrev.style.display = 'flex';
                lightboxNext.style.display = 'flex';
            } else {
                lightboxPrev.style.display = 'none';
                lightboxNext.style.display = 'none';
            }
        }
    }

    function openLightbox(type, src, altText, playlist = [], startIndex = 0) {
        if (!lightboxModal) return;

        if (Array.isArray(playlist) && playlist.length > 0) {
            currentPlaylist = playlist;
            currentPlaylistIndex = Math.max(0, Math.min(startIndex, playlist.length - 1));
        } else {
            currentPlaylist = [{ type, src, alt: altText, title: altText }];
            currentPlaylistIndex = 0;
        }

        renderActiveLightboxItem();
        lightboxModal.classList.add('active');
        lightboxModal.setAttribute('aria-hidden', 'false');
        document.body.style.overflow = 'hidden';
    }

    function prevLightboxItem() {
        if (currentPlaylist.length <= 1) return;
        currentPlaylistIndex = (currentPlaylistIndex - 1 + currentPlaylist.length) % currentPlaylist.length;
        renderActiveLightboxItem();
    }

    function nextLightboxItem() {
        if (currentPlaylist.length <= 1) return;
        currentPlaylistIndex = (currentPlaylistIndex + 1) % currentPlaylist.length;
        renderActiveLightboxItem();
    }

    function closeLightbox() {
        if (!lightboxModal || !lightboxContent) return;
        lightboxModal.classList.remove('active');
        lightboxModal.setAttribute('aria-hidden', 'true');
        lightboxContent.innerHTML = '';
        currentPlaylist = [];
        currentPlaylistIndex = 0;
        document.body.style.overflow = '';
    }

    if (lightboxClose) lightboxClose.addEventListener('click', closeLightbox);
    if (lightboxPrev) lightboxPrev.addEventListener('click', (e) => { e.stopPropagation(); prevLightboxItem(); });
    if (lightboxNext) lightboxNext.addEventListener('click', (e) => { e.stopPropagation(); nextLightboxItem(); });

    if (lightboxModal) {
        lightboxModal.addEventListener('click', (e) => {
            if (e.target === lightboxModal || e.target === lightboxClose) {
                closeLightbox();
            }
        });
    }

    document.addEventListener('keydown', (e) => {
        if (!lightboxModal || !lightboxModal.classList.contains('active')) return;
        if (e.key === 'Escape') closeLightbox();
        else if (e.key === 'ArrowLeft') prevLightboxItem();
        else if (e.key === 'ArrowRight') nextLightboxItem();
    });

    // =========================================================================
    // 1. SERVICES SECTION LOADER (8 Main Categories)
    // =========================================================================
    async function loadServices() {
        if (!servicesGrid) return;

        try {
            const response = await fetch(`data/products.json?t=${Date.now()}`, {
                cache: 'no-store',
                headers: { 'Cache-Control': 'no-cache', 'Pragma': 'no-cache' }
            });
            if (!response.ok) throw new Error('Failed to fetch services data');
            const data = await response.json();

            const rawProducts = data.products ? data.products : (Array.isArray(data) ? data : []);
            // Filter only active categories with titles
            const products = rawProducts.filter(p => p && p.title && p.title.trim().length > 0 && p.active !== false);
            products.sort((a, b) => (Number(a.order) || 0) - (Number(b.order) || 0));

            renderServices(products);
        } catch (error) {
            console.error('Error loading services:', error);
            servicesGrid.innerHTML = `
                <div style="grid-column: 1 / -1; text-align: center; padding: 30px; color: var(--text-light);">
                    <p>Services are loading. Please refresh if this takes too long.</p>
                </div>
            `;
        }
    }

    function renderServices(items) {
        servicesGrid.innerHTML = '';
        if (!items || items.length === 0) {
            servicesGrid.innerHTML = '<p style="grid-column: 1 / -1; text-align: center;">No categories available.</p>';
            return;
        }

        items.forEach(item => {
            const pageLink = item.slug ? `/${item.slug}` : (item.category ? `/products.html?id=${item.category}` : '#');
            const hasImg = item.image && item.image.trim().length > 0;
            const imgHtml = hasImg
                ? `<img src="${item.image}" alt="${item.title} by Creations by H&I" loading="lazy" width="300" height="300" onerror="this.onerror=null; this.parentElement.innerHTML='<div class=\\'service-placeholder\\'>🎀</div>';">`
                : `<div class="service-placeholder">🎀</div>`;

            const card = document.createElement('div');
            card.className = 'service-card reveal active';
            card.innerHTML = `
                <a href="${pageLink}" style="text-decoration: none; color: inherit; display: block; width: 100%;">
                    <div class="service-img">
                        ${imgHtml}
                    </div>
                    <h3>${item.title}</h3>
                </a>
                <div class="service-card-footer">
                    <a href="${pageLink}" class="btn wa-btn" style="border: 1.5px solid var(--accent-pink); padding: 9px 20px; font-size: 13px; font-weight: 600;">View Collection</a>
                </div>
            `;

            servicesGrid.appendChild(card);
        });
    }

    // =========================================================================
    // 2. FEATURED BEST SELLERS LOADER (4-6 Products)
    // =========================================================================
    async function loadFeaturedProducts() {
        if (!featuredGrid) return;

        let featuredItems = [];

        // 1. Try Firebase Firestore
        if (window.CreationsFirebase && window.CreationsFirebase.isConfigured()) {
            try {
                const fbFeatured = await window.CreationsFirebase.getFeaturedProducts();
                if (fbFeatured && fbFeatured.length > 0) {
                    featuredItems = fbFeatured;
                }
            } catch (fbErr) {
                console.warn('[App] Firebase featured fallback:', fbErr);
            }
        }

        // 2. Local fallback if empty
        if (featuredItems.length === 0) {
            const categoriesToFetch = ['baskets', 'flower_bouquets', 'cakes', 'balloon_boxes', 'crates', 'trousseau_packing'];
            for (const catId of categoriesToFetch) {
                try {
                    const res = await fetch(`data/${catId}.json?t=${Date.now()}`, { cache: 'no-store' });
                    if (res.ok) {
                        const data = await res.json();
                        const prods = data.products || (Array.isArray(data) ? data : []);
                        const matched = prods.find(p => p.featured && p.active !== false);
                        if (matched) {
                            matched.categoryId = catId;
                            featuredItems.push(matched);
                        }
                    }
                } catch (e) {}
                if (featuredItems.length >= 6) break;
            }
        }

        renderFeatured(featuredItems);
    }

    function renderFeatured(items) {
        if (!featuredGrid) return;
        const section = document.getElementById('featured');
        featuredGrid.innerHTML = '';

        if (!items || items.length === 0) {
            // Keep section hidden until admin adds featured products
            if (section) section.style.display = 'none';
            return;
        }

        if (section) section.style.display = '';

        items.forEach((product, idx) => {
            const docId = product.id && !product.id.startsWith('local_') ? product.id : idx;
            const detailUrl = `product-view.html?category=${product.categoryId || product.category || 'baskets'}&id=${docId}`;
            const encodedTitle = encodeURIComponent(`Hi! I want to order "${product.title}" from your website.`);
            const waLink = `https://wa.me/${WA_PHONE}?text=${encodedTitle}`;
            const fallbackImg = 'assets/images/category-baskets.jpg';
            const hasImage = !!(product.image && product.image.trim().length > 0);
            const hasVideo = !!(product.video && product.video.trim().length > 0);
            const videoPoster = (hasVideo && product.video.includes('res.cloudinary.com'))
                ? `poster="${product.video.replace(/\.(mp4|mov|webm|mkv)(\?.*)?$/i, '.jpg')}"`
                : '';
            const featuredMediaHtml = hasImage
                ? `<img src="${product.image}" alt="${product.title}" loading="lazy" onerror="this.onerror=null; this.src='${fallbackImg}';">`
                : hasVideo
                    ? `<video src="${product.video}" ${videoPoster} muted loop playsinline autoplay preload="metadata" style="max-width: 100%; max-height: 100%; width: auto; height: auto; object-fit: contain; display: block;"></video>`
                    : `<img src="${fallbackImg}" alt="${product.title}" loading="lazy">`;

            const card = document.createElement('div');
            card.className = 'product-card reveal active';
            card.innerHTML = `
                <a href="${detailUrl}" class="product-card-link-wrap">
                    <div class="product-media">
                        ${hasVideo ? `<div class="product-media-badge">🎬 ${hasImage ? 'Video' : 'Video Reel'}</div>` : ''}
                        ${featuredMediaHtml}
                        <div class="product-media-overlay">
                            <span class="overlay-view-badge">View Details &rarr;</span>
                        </div>
                    </div>
                </a>
                <div class="product-content">
                    <a href="${detailUrl}" style="text-decoration: none; color: inherit;">
                        <h3 class="product-title">${product.title}</h3>
                    </a>
                    <p class="product-desc">${product.description || 'Bespoke luxury handcrafted with care.'}</p>
                    <div class="product-card-actions">
                        <a href="${detailUrl}" class="btn-card-view">View Details</a>
                        <a href="${waLink}" class="btn-card-wa" target="_blank" rel="noopener noreferrer">Order on WhatsApp</a>
                    </div>
                </div>
            `;

            featuredGrid.appendChild(card);
        });
    }

    // =========================================================================
    // 3. EVENT PLANNER SECTION (Dynamic 4 Categories)
    // =========================================================================
    let allEvents = [];
    let currentFilter = 'All';

    function createEventWhatsAppLink(categoryName) {
        const cleanCategory = categoryName ? categoryName.trim() : 'Event Styling';
        const messageText = `Hello Creations by H&I! I am viewing your ${cleanCategory} portfolio. I would like to inquire about booking, pricing, and availability.`;
        return `https://wa.me/${WA_PHONE}?text=${encodeURIComponent(messageText)}`;
    }

    async function fetchEventPlannerData() {
        let categories = [];

        try {
            const res = await fetch(`data/events.json?t=${Date.now()}`, {
                cache: 'no-store',
                headers: { 'Cache-Control': 'no-cache', 'Pragma': 'no-cache' }
            });
            if (res.ok) {
                const data = await res.json();
                const list = data.categories || data.events;
                if (Array.isArray(list) && list.length > 0) {
                    categories = list.filter(item => item && item.is_active !== false);
                }
            }
        } catch (e) {
            console.info('[EventPlanner] Local events.json fetch fallback to defaults...');
        }

        if (categories.length === 0) {
            categories = [
                {
                    name: "Bridal & Baby Shower",
                    slug: "bridal-shower",
                    description: "Bespoke pastel florals, custom baby shower & bridal backdrops, balloon arches, and gold plinths in Karachi.",
                    cover_image: "assets/images/event-baby-shower.jpg?v=1",
                    video: "",
                    order: 1
                },
                {
                    name: "Wedding Home Decor",
                    slug: "wedding-home-decor",
                    description: "Opulent floral stages, candlelit Nikah walkways, royal sofa seating arrangements, and grand fairy light tunnels.",
                    cover_image: "assets/images/event-wedding-home-decor.jpg",
                    video: "",
                    order: 2
                },
                {
                    name: "Birthday Event",
                    slug: "birthday-event",
                    description: "Intimate canopy teepee tents, enchanted fairy lights, marquee letters, and customized theme birthday decor.",
                    cover_image: "assets/images/event-birthday-decor.jpg?v=1",
                    video: "assets/videos/event-celebration-reel.mp4",
                    order: 3
                },
                {
                    name: "Aqeeqah Decor",
                    slug: "aqeeqah-decor",
                    description: "Royal Lion King jungle themes, personalized baby name marquees, balloon garlands, and bespoke Aqeeqah styling in Karachi.",
                    cover_image: "assets/images/event-aqeeqah-decor.jpg?v=1",
                    video: "",
                    order: 4
                }
            ];
        }

        // Overlay live Cloud Firestore event media so Admin uploads appear instantly on Homepage
        if (window.CreationsFirebase && window.CreationsFirebase.isConfigured() && window.CreationsFirebase.getAllEventCategoriesMedia) {
            try {
                const fbGrouped = await window.CreationsFirebase.getAllEventCategoriesMedia();
                if (fbGrouped) {
                    categories = categories.map(cat => {
                        const liveMedia = fbGrouped[cat.slug];
                        if (Array.isArray(liveMedia)) {
                            const firstImgItem = liveMedia.find(m => m.thumbnail_url) || liveMedia.find(m => m.media_type === 'photo' && m.file_url);
                            const firstVidItem = liveMedia.find(m => m.media_type === 'video' && m.file_url);
                            return {
                                ...cat,
                                media: liveMedia,
                                cover_image: firstImgItem ? (firstImgItem.thumbnail_url || firstImgItem.file_url) : cat.cover_image,
                                video: firstVidItem ? firstVidItem.file_url : ''
                            };
                        }
                        return cat;
                    });
                }
            } catch (err) {
                console.warn('[EventPlanner] Firestore overlay fallback:', err);
            }
        }

        return categories;
    }

    function renderEventFilters(categories) {
        const filterContainer = document.getElementById('event-filters');
        if (!filterContainer) return;

        let html = `<button class="event-filter-btn active" data-filter="All">All Events</button>`;
        categories.forEach(cat => {
            const name = cat.name || cat.title;
            html += `<button class="event-filter-btn" data-filter="${cat.slug}">${name}</button>`;
        });

        filterContainer.innerHTML = html;

        const btns = filterContainer.querySelectorAll('.event-filter-btn');
        btns.forEach(btn => {
            btn.addEventListener('click', () => {
                btns.forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                currentFilter = btn.getAttribute('data-filter') || 'All';
                renderEventPlanner(allEvents, currentFilter);
            });
        });
    }

    function renderEventPlanner(items, filter = 'All') {
        if (!eventPlannerGrid) return;
        eventPlannerGrid.innerHTML = '';

        const validItems = (items || []).filter(item => {
            if (!item || typeof item !== 'object') return false;
            const name = item.name || item.title;
            return name && typeof name === 'string' && name.trim().length > 0 && item.is_active !== false;
        });

        const filtered = filter === 'All'
            ? validItems
            : validItems.filter(item => {
                const slugMatch = item.slug && item.slug.toLowerCase() === filter.toLowerCase();
                const nameMatch = (item.name || item.title || '').toLowerCase() === filter.toLowerCase();
                return slugMatch || nameMatch;
            });

        if (filtered.length === 0) {
            eventPlannerGrid.innerHTML = `
                <div style="grid-column: 1 / -1; text-align: center; padding: 30px; color: var(--text-light);">
                    <p>No events found for this category.</p>
                </div>
            `;
            return;
        }

        filtered.forEach((eventItem) => {
            const title = eventItem.name || eventItem.title || 'Special Event Celebration';
            const category = eventItem.name || eventItem.category || 'Event';
            const description = eventItem.description || 'Custom crafted styling, ambient illumination, and bespoke floral decor.';
            const slug = eventItem.slug || (title ? title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '') : '');
            const detailUrl = `/events/${slug}`;
            const waLink = createEventWhatsAppLink(category);

            const mediaList = Array.isArray(eventItem.media) ? eventItem.media.filter(m => m.is_active !== false) : [];
            const videos = mediaList.filter(m => m.media_type === 'video');
            const photos = mediaList.filter(m => m.media_type === 'photo');

            // Check for direct video reel or media video
            const videoReel = eventItem.video || eventItem.reel_video || (videos.length > 0 ? videos[0].file_url : null);
            const hasVideo = !!videoReel;

            let mediaBadgeText = '';
            if (hasVideo) {
                mediaBadgeText = '🎬 Watch Reel';
            } else if (videos.length > 0 && photos.length > 0) {
                mediaBadgeText = `${videos.length} Reels · ${photos.length} Photos`;
            } else if (videos.length > 0) {
                mediaBadgeText = `${videos.length} Reels`;
            } else if (photos.length > 0) {
                mediaBadgeText = `${photos.length} Photos`;
            } else {
                mediaBadgeText = 'Featured Decor';
            }

            const coverPoster = eventItem.cover_image || 'assets/images/event-baby-shower.jpg';

            const card = document.createElement('div');
            card.className = 'event-card reveal active';
            card.setAttribute('role', 'article');
            card.innerHTML = `
                <div class="event-media-wrap" ${hasVideo ? 'style="cursor: pointer;" title="Tap to watch full reel with sound"' : ''}>
                    <span class="event-dark-pill">${category}</span>
                    <span class="event-count-pill">${mediaBadgeText}</span>
                    ${hasVideo ? `
                        <video 
                            data-src="${videoReel}" 
                            poster="${coverPoster}" 
                            loop 
                            muted 
                            playsinline 
                            preload="none"
                            class="event-preview-video">
                        </video>
                        <div class="event-play-overlay">
                            <div class="event-play-circle" title="Tap to watch full reel with sound">
                                <svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>
                            </div>
                        </div>
                    ` : `
                        <img 
                            src="${coverPoster}" 
                            alt="${title} in Karachi by Creations by H&I" 
                            loading="lazy" 
                            width="500" 
                            height="350"
                            onerror="this.onerror=null; this.src='assets/images/event-baby-shower.jpg';">
                    `}
                </div>
                <div class="event-card-content">
                    <h3 class="event-card-title">${title}</h3>
                    <p class="event-card-desc">${description}</p>
                </div>
                <div class="event-card-actions">
                    <a href="${detailUrl}" class="btn-event-view-gallery">View Portfolio &rarr;</a>
                    <a href="${waLink}" class="btn-event-wa-icon" target="_blank" rel="noopener noreferrer" aria-label="Inquire about ${title} on WhatsApp" title="Inquire on WhatsApp">
                        💬
                    </a>
                </div>
            `;

            // If card has video, clicking the media preview opens Lightbox modal with full video & sound
            const mediaWrap = card.querySelector('.event-media-wrap');
            if (mediaWrap && hasVideo) {
                mediaWrap.addEventListener('click', (e) => {
                    e.stopPropagation();
                    openLightbox('video', videoReel, `${title} - Event Reel by Creations by H&I`);
                });
            }

            // Clicking elsewhere on card navigates to event detail page
            card.addEventListener('click', (e) => {
                if (e.target.closest('.btn-event-wa-icon')) return;
                if (e.target.closest('.event-media-wrap') && hasVideo) return;
                window.location.href = detailUrl;
            });

            eventPlannerGrid.appendChild(card);
        });

        // Lazy-load video reels only when user scrolls near Section 5
        const previewVideos = eventPlannerGrid.querySelectorAll('.event-preview-video[data-src]');
        if ('IntersectionObserver' in window) {
            const videoObserver = new IntersectionObserver((entries, observer) => {
                entries.forEach(entry => {
                    const vid = entry.target;
                    if (entry.isIntersecting) {
                        if (!vid.src && vid.dataset.src) {
                            vid.src = vid.dataset.src;
                            vid.load();
                        }
                        vid.play().catch(() => {});
                    } else {
                        if (vid.src) {
                            vid.pause();
                        }
                    }
                });
            }, { rootMargin: '150px 0px' });
            previewVideos.forEach(v => videoObserver.observe(v));
        } else {
            previewVideos.forEach(vid => {
                if (vid.dataset.src) vid.src = vid.dataset.src;
            });
        }
    }

    // =========================================================================
    // 2.5 DYNAMIC DEALS & VALUE BUNDLES LOADER
    // =========================================================================
    async function loadDeals() {
        const dealsGrid = document.getElementById('deals-grid');
        if (!dealsGrid) return;

        let dealsList = [];

        // 1. Try Firebase Cloud Firestore
        if (window.CreationsFirebase && window.CreationsFirebase.isConfigured()) {
            try {
                const fbDeals = await window.CreationsFirebase.getDeals();
                if (Array.isArray(fbDeals) && fbDeals.length > 0) {
                    dealsList = fbDeals;
                }
            } catch (e) {
                console.warn('[Deals] Firebase fetch fallback:', e);
            }
        }

        // 2. Local JSON fallback
        if (dealsList.length === 0) {
            try {
                const res = await fetch(`data/deals.json?t=${Date.now()}`, { cache: 'no-store' });
                if (res.ok) {
                    const data = await res.json();
                    dealsList = data.deals || (Array.isArray(data) ? data : []);
                }
            } catch (e) {}
        }

        if (!dealsList || dealsList.length === 0) return;

        dealsList.sort((a, b) => (Number(a.order) || 99) - (Number(b.order) || 99));

        let html = '';
        dealsList.forEach(deal => {
            if (deal.active === false) return;

            const isTeaser = deal.type === 'teaser';
            const ribbon = deal.ribbon || (isTeaser ? '🔒 DROPPING SOON' : '🔥 SPECIAL DEAL');
            const slotTag = deal.slotTag || (isTeaser ? '✨ VIP Early Access' : '⚡ Limited Slots');
            const category = deal.category || (isTeaser ? '🎉 Weekend Mystery Drop' : '🎂 Celebration Combo');
            const title = deal.title || 'Exclusive Value Bundle';
            const description = deal.description || '';
            const items = Array.isArray(deal.items) ? deal.items : [];
            const waPhone = '923096708144';
            const waMsg = encodeURIComponent(deal.waMessage || `Hi Creations by H&I! I want to inquire about the deal: ${title}`);
            const waUrl = `https://wa.me/${waPhone}?text=${waMsg}`;

            if (isTeaser) {
                const teaserIcon = deal.teaserIcon || '🎁';
                const teaserDropTime = deal.teaserDropTime || '🔒 Drops This Weekend';
                const perkTitle = deal.perkTitle || '🎁 VIP WhatsApp Subscriber Perk:';
                const perkDesc = deal.perkDesc || 'Get the private reveal photo & book before it sells out.';

                const itemsHtml = items.map(it => `<li><span class="deal-check">✨</span> ${it}</li>`).join('');

                html += `
                <article class="deal-card deal-card-teaser reveal active">
                    <div class="deal-badge-ribbon" style="background: #2c2527;">${ribbon}</div>
                    <div class="deal-slot-tag" style="background: #FFF9FB; color: #8b3a58;">${slotTag}</div>
                    
                    <div class="deal-teaser-media">
                        <div class="teaser-mystery-icon">${teaserIcon}</div>
                        <div class="teaser-lock-badge">${teaserDropTime}</div>
                    </div>

                    <div class="deal-body">
                        <div class="deal-category-tag" style="background: #FCE8EE; color: #8b3a58;">${category}</div>
                        <h3 class="deal-title">${title}</h3>
                        <p class="deal-desc">${description}</p>
                        
                        <ul class="deal-items-list">
                            ${itemsHtml}
                        </ul>

                        <div class="deal-teaser-perk-box">
                            <span class="teaser-perk-title">${perkTitle}</span>
                            <span class="teaser-perk-desc">${perkDesc}</span>
                        </div>

                        <a href="${waUrl}" class="deal-claim-btn teaser-claim-btn" target="_blank" rel="noopener noreferrer">
                            🔔 Notify Me First on WhatsApp
                        </a>
                    </div>
                </article>
                `;
            } else {
                const oldPriceText = deal.oldPrice ? `Rs. ${Number(deal.oldPrice).toLocaleString()}` : '';
                const newPriceText = deal.newPrice ? `Rs. ${Number(deal.newPrice).toLocaleString()}` : '';
                const saveBadge = deal.saveAmount ? `<span class="deal-save-badge">${deal.saveAmount}</span>` : '';
                const itemsHtml = items.map(it => `<li><span class="deal-check">✔</span> ${it}</li>`).join('');
                const imgUrl = deal.image || 'assets/images/category-flower-bouquet.jpg';

                html += `
                <article class="deal-card reveal active">
                    <div class="deal-badge-ribbon">${ribbon}</div>
                    <div class="deal-slot-tag">${slotTag}</div>
                    <div class="deal-media">
                        <img src="${imgUrl}" alt="${title}" loading="lazy" width="400" height="260" onerror="this.src='assets/images/category-flower-bouquet.jpg'">
                        <div class="deal-media-overlay"></div>
                    </div>
                    <div class="deal-body">
                        <div class="deal-category-tag">${category}</div>
                        <h3 class="deal-title">${title}</h3>
                        <p class="deal-desc">${description}</p>
                        
                        <ul class="deal-items-list">
                            ${itemsHtml}
                        </ul>

                        <div class="deal-pricing-row">
                            <div class="deal-price-box">
                                ${oldPriceText ? `<span class="deal-old-price">${oldPriceText}</span>` : ''}
                                ${newPriceText ? `<span class="deal-new-price">${newPriceText}</span>` : ''}
                            </div>
                            ${saveBadge}
                        </div>

                        <div class="deal-countdown-box deal-countdown" data-target-hours="${deal.targetHours || 24}">
                            <span class="countdown-label">⏰ Deal Ends In:</span>
                            <div class="countdown-timer">
                                <span class="timer-unit"><strong class="t-hours">11</strong>h</span>
                                <span class="timer-colon">:</span>
                                <span class="timer-unit"><strong class="t-mins">42</strong>m</span>
                                <span class="timer-colon">:</span>
                                <span class="timer-unit"><strong class="t-secs">18</strong>s</span>
                            </div>
                        </div>

                        <a href="${waUrl}" class="deal-claim-btn" target="_blank" rel="noopener noreferrer">
                            💬 Claim Deal on WhatsApp
                        </a>
                    </div>
                </article>
                `;
            }
        });

        if (html) {
            dealsGrid.innerHTML = html;
            initDealTimers();
        }
    }

    // =========================================================================
    // 2.6 LIVE DEALS COUNTDOWN TIMERS
    // =========================================================================
    function initDealTimers() {
        const timerBoxes = document.querySelectorAll('.deal-countdown');
        if (!timerBoxes.length) return;

        function updateTimers() {
            const now = new Date();
            // Calculate remaining time till midnight (Karachi / local)
            const endOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59);
            let diffMs = endOfDay - now;
            if (diffMs <= 0) diffMs = 1000 * 60 * 60 * 12; // Safety loop

            const totalSecs = Math.floor(diffMs / 1000);
            const hrs = Math.floor(totalSecs / 3600);
            const mins = Math.floor((totalSecs % 3600) / 60);
            const secs = totalSecs % 60;

            timerBoxes.forEach(box => {
                const hrsEl = box.querySelector('.t-hours');
                const minsEl = box.querySelector('.t-mins');
                const secsEl = box.querySelector('.t-secs');

                if (hrsEl) hrsEl.textContent = String(hrs).padStart(2, '0');
                if (minsEl) minsEl.textContent = String(mins).padStart(2, '0');
                if (secsEl) secsEl.textContent = String(secs).padStart(2, '0');
            });
        }

        updateTimers();
        setInterval(updateTimers, 1000);
    }

    // Initialize all sections
    loadDeals();
    initDealTimers();
    loadServices();
    loadFeaturedProducts();

    try {
        allEvents = await fetchEventPlannerData();
        allEvents.sort((a, b) => (Number(a.order) || 99) - (Number(b.order) || 99));
        renderEventFilters(allEvents);
        renderEventPlanner(allEvents, currentFilter);
    } catch (err) {
        console.error('Failed to initialize Event Planner:', err);
    }
});
