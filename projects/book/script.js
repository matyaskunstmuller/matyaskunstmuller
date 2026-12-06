let instructionsHidden = false;

function hideInstructions() {
    if (instructionsHidden) return;
    const instructionPage = document.getElementById('instruction-page');
    if (instructionPage) {
        instructionPage.classList.add('hidden');
        instructionsHidden = true;
    }
}

// =================================================================
//  KONFIGURACE A GLOBÁLNÍ PROMĚNNÉ
// =================================================================
const CONFIG = {
    animationDuration: 500,
    snapDuration: 350,
    wheelSensitivity: 0.0025,
    touchSwipeThreshold: 10,
    lightboxAnimDuration: 250
};

const mediaOverlays = {
    1: { right: 'assets/ome.webm' },
    2: { right: 'assets/S3B-2_overlay.webm' },
    3: { right: 'assets/360-2_overlay.webm' },
    4: { left: 'assets/Piktogramy pro školu-1_overlay.webm', right: 'assets/Piktogramy pro školu-2_overlay.webm' },
    5: { left: 'assets/bertik_1_overlay.webm', right: 'assets/bertik_2_overlay.webm' },
    6: { left: 'assets/busking a ztohoven-1_overlay.webm', right: 'assets/ztohoven_overlay.webm' },
    7: { right: 'assets/Typotrip-2_overlay.webm' },
    8: { right: 'assets/blokkada_overlay.webm' },
    10: { right: 'assets/city smog-2_overlay.webm' }, 
    11: { right: 'assets/1-txt-2_overlay_1.webm' }, 
    12: { left: 'assets/skicaky_1_overlay.webm', right: 'assets/skicaky_2_overlay.webm' }, 
};

const book = document.getElementById('book');
const bookViewport = document.querySelector('.book-viewport');
const slider = document.getElementById('pageSlider');
const interactiveLayer = document.getElementById('interactive-layer');
const lightbox = document.getElementById('lightbox');
const lightboxStage = document.getElementById('lightbox-stage');
const lightboxPrevBtn = document.getElementById('lightboxPrev');
const lightboxNextBtn = document.getElementById('lightboxNext');
const lightboxReel = document.getElementById('lightbox-reel');
const papers = Array.from(document.querySelectorAll('.paper'));


const state = {
    currentSpread: 0,
    maxSpread: papers.length,
    isAnimating: false,
    touchStartX: null,
    touchStartY: null,
};

let galleryItems = [];
let spreadsWithItems = [];
let spreadItems = [];
let currentSpreadItemIndex = 0;
let isLightboxAnimating = false;
let lastRenderedSpread = -1; // Optimalizace: pro vykreslování tlačítek
let overlayLoadTimer = null;
let overlayNextPreloadTimer = null;

const SPREAD_TO_NAV_ID_MAP = {
    2: 'portfolio-s2', 3: 'portfolio-s3', 4: 'portfolio-s4', 5: 'portfolio-s5',
    6: 'portfolio-s6', 7: 'portfolio-s7', 8: 'portfolio-s8', 9: 'portfolio-s9',   
    10: 'portfolio-s10', 11: 'portfolio-s11', 12: 'portfolio-s12', 13: 'portfolio-s13', 
    14: 'portfolio-s14'
};

// =================================================================
//  POMOCNÉ FUNKCE (VIDEO)
// =================================================================

/**
 * Vytvoří video element s volitelným lazy-loadingem (src se nastaví až při zobrazení).
 */
function createCrossBrowserVideo(src, showControls = false, autoplay = true, lazy = false) {
    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.disablePictureInPicture = true;

    if (autoplay) {
        video.autoplay = true;
        video.loop = true;
    }

    if (showControls) {
        video.controls = true;
        video.muted = false;
        video.autoplay = false;
    }

    video.dataset.src = src;
    if (lazy) {
        video.preload = 'none';
    } else {
        video.preload = 'auto';
        video.src = src;
    }

    return video;
}

function getVideoThumbPath(mediaSrc) {
    const cleanPath = mediaSrc.replace(/^media\//, '');
    const dotIndex = cleanPath.lastIndexOf('.');
    const baseName = dotIndex !== -1 ? cleanPath.substring(0, dotIndex) : cleanPath;
    return `media/thumbnails/${baseName}.webp`;
}

function managePageLoading(currentSpread) {
    const buffer = 3;
    const start = Math.max(0, Math.floor(currentSpread) - buffer);
    const end = Math.min(papers.length, Math.floor(currentSpread) + buffer);

    for (let i = start; i < end; i++) {
        const paper = papers[i];
        if (!paper) continue;
        const lazyImages = paper.querySelectorAll('img[data-src]');
        lazyImages.forEach(img => {
            img.src = img.dataset.src;
            img.removeAttribute('data-src');
        });
    }
}

// =================================================================
//  LOGIKA KNIHY A POSUVNÍKU
// =================================================================

function updateBook(spread) {
    // 1. Transformace - musí běžet plynule (každý frame)
    papers.forEach((paper, index) => {
        const progress = Math.max(0, Math.min(1, spread - index));
        const rotation = -progress * 180;
        paper.style.transform = `rotateY(${rotation}deg)`;
        paper.style.zIndex = spread > index ? index : state.maxSpread - index;
    });

    // 2. Těžké operace (DOM) - děláme jen když se změní číslo stránky
    const currentIntSpread = Math.floor(spread);
    if (currentIntSpread !== lastRenderedSpread) {
        renderButtons(currentIntSpread);
        managePageLoading(spread);
        scheduleMediaOverlaysForSpread(currentIntSpread);
        lastRenderedSpread = currentIntSpread;
    }
}

function renderButtons(spread) {
    interactiveLayer.innerHTML = '';
    const relevantButtons = buttonData.filter(btn => btn.spread === spread);

    relevantButtons.forEach(data => {
        const element = document.createElement(data.url ? 'a' : 'div');
        element.className = 'interactive-button';

        if (data.url) {
            element.href = data.url;
            element.target = '_blank';
        } else {
            element.setAttribute('role', 'button');
            const galleryIndex = galleryItems.findIndex(item => item === data);
            if (galleryIndex !== -1) {
                element.addEventListener('click', () => {
                    openLightbox(galleryIndex);
                });
            }
        }
        Object.assign(element.style, data.styles);
        interactiveLayer.appendChild(element);
    });
}

// =================================================================
//  LIGHTBOX
// =================================================================

function openLightbox(index) {
    const clickedItem = galleryItems[index];
    if (!clickedItem) return;
    pauseAllOverlays();
    const targetSpread = clickedItem.spread;
    lightbox.classList.add('show');
    document.body.style.overflow = 'hidden';
    lightboxPrevBtn.style.display = 'block';
    lightboxNextBtn.style.display = 'block';
    const currentBookSpread = Math.round(parseFloat(slider.value));
    if (targetSpread !== currentBookSpread) {
        animateTo(
            parseFloat(slider.value),
            targetSpread,
            CONFIG.animationDuration,
            () => loadSpreadItems(targetSpread, clickedItem)
        );
    } else {
        loadSpreadItems(targetSpread, clickedItem);
    }
}

function unloadLightboxVideos() {
    lightboxStage.querySelectorAll('video').forEach(v => {
        v.pause();
        v.removeAttribute('src');
        v.load();
    });
}

function closeLightbox() {
    unloadLightboxVideos();
    const loader = document.getElementById('lightbox-loader');
    if (loader) loader.classList.remove('active');
    lightbox.classList.remove('show');
    document.body.style.overflow = '';
    lightboxStage.innerHTML = '';
    lightboxReel.innerHTML = '';
    document.getElementById('lightbox-dots').innerHTML = '';
    const overlayTexts = lightbox.querySelectorAll('.lightbox-text-overlay');
    overlayTexts.forEach(el => el.remove());
    lightbox.classList.remove('has-multiple-items');
    spreadItems = [];
    currentSpreadItemIndex = 0;
    resumeCurrentOverlays();
}

function setCurrentSpreadItem(index) {
    if (index < 0 || index >= spreadItems.length) {
        console.warn(`Index ${index} je mimo rozsah.`);
        return;
    }
    currentSpreadItemIndex = index;
    updateLightboxView();
}

function loadSpreadItems(spread, itemToSelect = null) {
    unloadLightboxVideos();
    lightboxStage.innerHTML = '';
    lightboxReel.innerHTML = '';
    document.getElementById('lightbox-dots').innerHTML = '';
    const oldOverlayTexts = lightbox.querySelectorAll('.lightbox-text-overlay');
    oldOverlayTexts.forEach(el => el.remove());
    spreadItems = [];
    currentSpreadItemIndex = 0;
    const itemsForSpread = galleryItems.filter(item => item.spread === spread);
    const initialIndex = itemToSelect ? Math.max(0, itemsForSpread.indexOf(itemToSelect)) : 0;

    itemsForSpread.forEach((itemData, index) => {
        const isInitial = index === initialIndex;
        const itemWrapper = document.createElement('div');
        itemWrapper.className = 'lightbox-item';
        let mediaElement = null;
        let textElement = null;
        let overlayTextElement = null;
        if (itemData.mediaSrc) {
            let mediaType = '';
            let videoId = '';
            let mediaSrcPath = itemData.mediaSrc;
            const showControls = itemData.mediaControls === true;
            if (mediaSrcPath.startsWith('http')) {
                try {
                    const url = new URL(mediaSrcPath);
                    if (url.hostname.includes('vimeo.com')) {
                        mediaType = 'vimeo';
                        videoId = url.pathname.substring(1).split('/')[0];
                    } else {
                        const extension = url.pathname.split('.').pop().toLowerCase();
                        if (['mp4', 'webm', 'gif'].includes(extension)) mediaType = 'localVideo';
                        else if (['jpg', 'jpeg', 'png', 'webp', 'svg'].includes(extension)) mediaType = 'image';
                    }
                } catch (e) { console.error(`Chybná URL v buttons.js: ${mediaSrcPath}`, e); }
            } else {
                const srcParts = mediaSrcPath.split('.');
                const extension = srcParts[srcParts.length - 1].toLowerCase();
                if (extension === 'vimeo') {
                    mediaType = extension;
                    videoId = mediaSrcPath.split('_').pop().split('.')[0];
                } else if (['mp4', 'webm', 'gif'].includes(extension)) {
                    mediaType = 'localVideo';
                } else {
                    mediaType = 'image';
                }
            }
            if (mediaType === 'vimeo') {
                mediaElement = document.createElement('iframe');
                let vimeoSrc = `https://player.vimeo.com/video/${videoId}?autoplay=1&loop=1&autopause=0&muted=1`;
                vimeoSrc += showControls ? '&controls=1' : '&controls=0';
                if (isInitial) mediaElement.src = vimeoSrc;
                mediaElement.dataset.src = vimeoSrc;
                Object.assign(mediaElement, { frameborder: '0', allow: 'autoplay; fullscreen; picture-in-picture', allowfullscreen: true });
            } else if (mediaType === 'localVideo') {
                // Lazy-load: src nastavujeme jen aktivnímu videu, ostatní čekají na přepnutí
                mediaElement = createCrossBrowserVideo(mediaSrcPath, showControls, !showControls, !isInitial);
                mediaElement.classList.add('lightbox-media');
                mediaElement.dataset.src = mediaSrcPath;

                // Přidání indikátoru načítání (jen pokud jde o aktuálně aktivní položku)
                mediaElement.addEventListener('waiting', () => {
                    if (spreadItems[currentSpreadItemIndex]?.contains(mediaElement)) {
                        const loader = document.getElementById('lightbox-loader');
                        if (loader) loader.classList.add('active');
                    }
                });
                mediaElement.addEventListener('playing', () => {
                    if (spreadItems[currentSpreadItemIndex]?.contains(mediaElement)) {
                        const loader = document.getElementById('lightbox-loader');
                        if (loader) loader.classList.remove('active');
                    }
                });
                mediaElement.addEventListener('canplay', () => {
                    if (spreadItems[currentSpreadItemIndex]?.contains(mediaElement)) {
                        const loader = document.getElementById('lightbox-loader');
                        if (loader) loader.classList.remove('active');
                    }
                });

            } else if (mediaType === 'image') {
                mediaElement = document.createElement('img');
                if (!isInitial) mediaElement.loading = 'lazy';
                mediaElement.src = mediaSrcPath;
                mediaElement.className = 'lightbox-media';
            }
        }
        if (itemData.text) {
            if (mediaElement) {
                overlayTextElement = document.createElement('div');
                overlayTextElement.className = 'lightbox-text-overlay';
                overlayTextElement.innerHTML = itemData.text.replace(/\n/g, '<br>');
                overlayTextElement.dataset.index = index;
            } else {
                textElement = document.createElement('div');
                textElement.className = 'lightbox-text';
                textElement.innerHTML = itemData.text.replace(/\n/g, '<br>');
            }
        }
        if (mediaElement) itemWrapper.appendChild(mediaElement);
        else if (textElement) itemWrapper.appendChild(textElement);
        if (mediaElement || textElement) {
            lightboxStage.appendChild(itemWrapper);
            spreadItems.push(itemWrapper);
            if (itemData === itemToSelect) currentSpreadItemIndex = index;
        }
        if (overlayTextElement) lightbox.appendChild(overlayTextElement);
        if (mediaElement || textElement) {
            const thumb = document.createElement('button');
            thumb.className = 'reel-thumbnail';
            thumb.dataset.index = index;
            thumb.setAttribute('aria-label', `Zobrazit položku ${index + 1}`);
            if (itemData.mediaSrc) {
                let thumbMediaType = '';
                const mediaSrc = itemData.mediaSrc;
                if (mediaSrc.startsWith('http')) {
                    if (mediaSrc.includes('vimeo.com')) thumbMediaType = 'vimeo';
                    else {
                        const ext = mediaSrc.split('.').pop().toLowerCase();
                        if (['mp4', 'webm', 'gif'].includes(ext)) thumbMediaType = 'localVideo';
                        else if (['jpg', 'jpeg', 'png', 'webp', 'svg'].includes(ext)) thumbMediaType = 'image';
                    }
                } else {
                    const ext = mediaSrc.split('.').pop().toLowerCase();
                    if (ext === 'vimeo') thumbMediaType = ext;
                    else if (['mp4', 'webm', 'gif'].includes(ext)) thumbMediaType = 'localVideo';
                    else thumbMediaType = 'image';
                }
                if (thumbMediaType === 'image') {
                    const img = document.createElement('img');
                    img.loading = 'lazy';
                    img.src = mediaSrc;
                    img.alt = `Náhled ${index + 1}`;
                    thumb.appendChild(img);
                } else if (thumbMediaType === 'localVideo') {
                    // Místo druhého <video> elementu načteme lehký .webp náhled (pár KB)
                    const img = document.createElement('img');
                    img.loading = 'lazy';
                    img.src = getVideoThumbPath(mediaSrc);
                    img.alt = `Náhled videa ${index + 1}`;
                    img.onerror = () => {
                        thumb.innerHTML = '<span>VIDEO</span>';
                        thumb.classList.add('is-placeholder');
                    };
                    thumb.appendChild(img);
                } else if (thumbMediaType === 'vimeo') {
                    thumb.innerHTML = '<span>VIDEO</span>';
                    thumb.classList.add('is-placeholder');
                }
            } else if (itemData.text) {
                thumb.innerHTML = '<span>TEXT</span>';
                thumb.classList.add('is-placeholder');
            }
            thumb.addEventListener('click', () => setCurrentSpreadItem(index));
            lightboxReel.appendChild(thumb);
        }
    });
    const dotsContainer = document.getElementById('lightbox-dots');
    dotsContainer.innerHTML = '';
    if (spreadItems.length > 1) {
        spreadItems.forEach((_, index) => {
            const dot = document.createElement('button');
            dot.className = 'lightbox-dot';
            dot.dataset.index = index;
            dot.setAttribute('aria-label', `Zobrazit položku ${index + 1}`);
            dot.addEventListener('click', () => setCurrentSpreadItem(index));
            dotsContainer.appendChild(dot);
        });
    }
    if (spreadItems.length > 1) lightbox.classList.add('has-multiple-items');
    else lightbox.classList.remove('has-multiple-items');
    updateLightboxView();
}

function updateLightboxView() {
    if (spreadItems.length === 0) return;
    const prevIndex = (currentSpreadItemIndex - 1 + spreadItems.length) % spreadItems.length;
    const nextIndex = (currentSpreadItemIndex + 1) % spreadItems.length;

    spreadItems.forEach((item, index) => {
        item.classList.remove('active', 'prev', 'next');
        const video = item.querySelector('video');
        const iframe = item.querySelector('iframe');
        if (index === currentSpreadItemIndex) {
            item.classList.add('active');
            if (video) {
                if (!video.getAttribute('src') && video.dataset.src) {
                    video.preload = 'auto';
                    video.src = video.dataset.src;
                    video.load();
                }
                video.play().catch(e => console.log("Autoplay block"));
            }
            if (iframe) {
                const currentSrc = iframe.dataset.src;
                if (currentSrc && iframe.src !== currentSrc) iframe.src = currentSrc;
            }
        } else if (index === prevIndex && spreadItems.length > 1) {
            item.classList.add('prev');
            if (video) video.pause();
            if (iframe) iframe.src = '';
        } else if (index === nextIndex && spreadItems.length > 1) {
            item.classList.add('next');
            if (video) video.pause();
            if (iframe) iframe.src = '';
        } else {
            if (video) {
                video.pause();
                if (video.getAttribute('src')) {
                    video.removeAttribute('src');
                    video.load();
                }
            }
            if (iframe) iframe.src = '';
        }
    });

    // Ukažme loader hned při přepnutí (pokud aktivní video ještě není připravené)
    const loader = document.getElementById('lightbox-loader');
    if (loader) {
        const activeItem = spreadItems[currentSpreadItemIndex];
        const activeVideo = activeItem.querySelector('video');
        if (activeVideo && activeVideo.readyState < 3) {
            loader.classList.add('active');
        } else {
            loader.classList.remove('active');
        }
    }

    const thumbnails = document.querySelectorAll('.reel-thumbnail');
    thumbnails.forEach((thumb, index) => {
        if (index === currentSpreadItemIndex) {
            thumb.classList.add('active');
            thumb.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
        } else {
            thumb.classList.remove('active');
        }
    });
    const dots = document.querySelectorAll('.lightbox-dot');
    dots.forEach((dot, index) => {
        if (index === currentSpreadItemIndex) dot.classList.add('active');
        else dot.classList.remove('active');
    });
    const overlayTexts = lightbox.querySelectorAll('.lightbox-text-overlay');
    overlayTexts.forEach(textEl => {
        const textIndex = parseInt(textEl.dataset.index, 10);
        if (textIndex === currentSpreadItemIndex) textEl.classList.add('active');
        else textEl.classList.remove('active');
    });
}

function changeSpreadItem(direction) {
    if (isLightboxAnimating || spreadItems.length <= 1) return;
    isLightboxAnimating = true;
    currentSpreadItemIndex = (currentSpreadItemIndex + direction + spreadItems.length) % spreadItems.length;
    updateLightboxView();
    setTimeout(() => { isLightboxAnimating = false; }, CONFIG.lightboxAnimDuration);
}

function setupEventListeners() {
    // === OPTIMALIZACE PRO MOBIL (Throttling) ===
    let isTicking = false;
    slider.addEventListener('input', () => {
        if (!isTicking) {
            window.requestAnimationFrame(() => {
                updateBook(parseFloat(slider.value));
                isTicking = false;
            });
            isTicking = true;
        }
    }, { passive: true });

    slider.addEventListener('change', () => {
        const currentValue = parseFloat(slider.value);
        const targetSpread = Math.round(currentValue);
        if (Math.abs(currentValue - targetSpread) > 0.001) {
            animateTo(currentValue, targetSpread, CONFIG.snapDuration);
        }
    });

    document.getElementById('arrowLeft').addEventListener('click', () => changeSpread(-1));
    document.getElementById('arrowRight').addEventListener('click', () => changeSpread(1));

    document.addEventListener('keydown', (event) => {
        if (lightbox.classList.contains('show')) {
            if (event.key === 'ArrowLeft') findNextSpreadWithItems(-1);
            if (event.key === 'ArrowRight') findNextSpreadWithItems(1);
            if (event.key === 'ArrowUp') changeSpreadItem(-1);
            if (event.key === 'ArrowDown') changeSpreadItem(1);
            if (event.key === 'Escape') closeLightbox();
        } else {
            if (event.key === 'ArrowLeft') changeSpread(-1);
            if (event.key === 'ArrowRight') changeSpread(1);
        }
    });

    window.addEventListener('hashchange', () => {
        const hash = location.hash;
        let targetSpread = 0;
        if (hash.startsWith('#spread=')) {
            targetSpread = parseInt(hash.substring(8), 10);
            if (isNaN(targetSpread)) targetSpread = 0;
        }
        if (Math.abs(parseFloat(slider.value) - targetSpread) > 0.01) {
            animateTo(parseFloat(slider.value), targetSpread, CONFIG.animationDuration);
        }
    });

    setupLightboxControls();
    setupWheel();
    setupTouchGestures();
}

function findNextSpreadWithItems(direction) {
    if (state.isAnimating || spreadsWithItems.length === 0) return;
    const currentBookSpread = Math.round(parseFloat(slider.value));
    let currentSpreadIndex = spreadsWithItems.indexOf(currentBookSpread);
    let nextSpreadIndex;
    if (currentSpreadIndex === -1) {
        if (direction > 0) {
            nextSpreadIndex = spreadsWithItems.findIndex(s => s > currentBookSpread);
            if (nextSpreadIndex === -1) nextSpreadIndex = 0;
        } else {
            const reversedIndex = [...spreadsWithItems].reverse().findIndex(s => s < currentBookSpread);
            if (reversedIndex === -1) nextSpreadIndex = spreadsWithItems.length - 1;
            else nextSpreadIndex = spreadsWithItems.length - 1 - reversedIndex;
        }
    } else {
        nextSpreadIndex = (currentSpreadIndex + direction + spreadsWithItems.length) % spreadsWithItems.length;
    }
    const targetSpread = spreadsWithItems[nextSpreadIndex];
    if (targetSpread !== currentBookSpread) {
        loadSpreadItems(targetSpread, null);
        animateTo(parseFloat(slider.value), targetSpread, CONFIG.animationDuration, null);
    }
}

function changeSpread(delta) {
    if (state.isAnimating) return;
    const current = Math.round(parseFloat(slider.value));
    const target = Math.max(0, Math.min(state.maxSpread, current + delta));
    if (current !== target) {
        animateTo(parseFloat(slider.value), target, CONFIG.animationDuration);
    }
}

function animateTo(start, end, duration, onCompleteCallback = null) {
    if (state.isAnimating && duration > 0) return;
    state.isAnimating = true;
    const startTime = performance.now();

    const frame = (currentTime) => {
        const elapsed = currentTime - startTime;
        const progress = (duration === 0) ? 1 : Math.min(elapsed / duration, 1);
        const ease = 0.5 * (1 - Math.cos(Math.PI * progress));
        const currentVal = (duration === 0) ? end : (start + (end - start) * ease);

        slider.value = currentVal;
        updateBook(currentVal);

        if (progress < 1) {
            requestAnimationFrame(frame);
        } else {
            state.isAnimating = false;
            slider.value = end;
            updateBook(end);
            renderButtons(end);

            const roundedEnd = Math.round(end);
            if (location.hash !== `#spread=${roundedEnd}`) {
                history.replaceState(null, '', `#spread=${roundedEnd}`);
            }

            const activeNavID = SPREAD_TO_NAV_ID_MAP[roundedEnd] || 'portfolio';
            createNav('../../', activeNavID);

            if (onCompleteCallback) {
                onCompleteCallback();
            }
        }
    };
    requestAnimationFrame(frame);
}

function setupWheel() {
    let wheelAccumulator = 0;
    let isWheelAnimating = false;
    bookViewport.addEventListener('wheel', event => {
        event.preventDefault();
        wheelAccumulator += event.deltaY * CONFIG.wheelSensitivity;
        if (!isWheelAnimating) {
            isWheelAnimating = true;
            animateWheel();
        }
    }, { passive: false });

    function animateWheel() {
        if (Math.abs(wheelAccumulator) < 0.001) {
            isWheelAnimating = false;
            const target = Math.round(parseFloat(slider.value));
            animateTo(parseFloat(slider.value), target, CONFIG.snapDuration);
            return;
        }
        const current = parseFloat(slider.value);
        const step = wheelAccumulator * 0.15;
        wheelAccumulator -= step;
        const nextVal = Math.max(0, Math.min(state.maxSpread, current + step));
        slider.value = nextVal;
        updateBook(nextVal);
        requestAnimationFrame(animateWheel);
    }
}

function setupTouchGestures() {
    bookViewport.addEventListener('touchstart', (event) => {
        state.touchStartX = event.changedTouches[0].screenX;
    }, { passive: true });
    bookViewport.addEventListener('touchend', (event) => {
        if (state.touchStartX === null) return;
        const touchEndX = event.changedTouches[0].screenX;
        const deltaX = touchEndX - state.touchStartX;
        if (Math.abs(deltaX) > CONFIG.touchSwipeThreshold) {
            changeSpread(deltaX < 0 ? 1 : -1);
        }
        state.touchStartX = null;
    });
}

function setupLightboxWheel() {
    let isWheeling = false;
    let wheelGestureTimeout = null;
    const WHEEL_GESTURE_END_DELAY = 50;
    lightbox.addEventListener('wheel', (e) => {
        e.preventDefault();
        if (wheelGestureTimeout) clearTimeout(wheelGestureTimeout);
        wheelGestureTimeout = setTimeout(() => { isWheeling = false; wheelGestureTimeout = null; }, WHEEL_GESTURE_END_DELAY);
        if (!isWheeling && !isLightboxAnimating && !state.isAnimating) {
            const deltaY = e.deltaY, deltaX = e.deltaX, absY = Math.abs(deltaY), absX = Math.abs(deltaX), threshold = 1;
            if (absY > absX && absY > threshold) {
                isWheeling = true;
                if (deltaY > threshold) changeSpreadItem(1);
                else if (deltaY < -threshold) changeSpreadItem(-1);
                else isWheeling = false;
            }
        }
    }, { passive: false });
}

function setupLightboxTouchGestures() {
    lightbox.addEventListener('touchmove', (event) => { event.preventDefault(); }, { passive: false });
    lightboxStage.addEventListener('touchstart', (event) => {
        state.touchStartX = event.changedTouches[0].screenX;
        state.touchStartY = event.changedTouches[0].screenY;
    }, { passive: true });
    lightboxStage.addEventListener('touchend', (event) => {
        if (state.touchStartX === null || state.touchStartY === null) {
            state.touchStartX = null;
            state.touchStartY = null;
            return;
        }
        const touchEndX = event.changedTouches[0].screenX, touchEndY = event.changedTouches[0].screenY;
        const deltaX = touchEndX - state.touchStartX, deltaY = touchEndY - state.touchStartY;
        if (Math.abs(deltaX) > Math.abs(deltaY)) {
            if (Math.abs(deltaX) > CONFIG.touchSwipeThreshold) findNextSpreadWithItems(deltaX < 0 ? 1 : -1);
        } else {
            if (Math.abs(deltaY) > CONFIG.touchSwipeThreshold) changeSpreadItem(deltaY < 0 ? 1 : -1);
        }
        state.touchStartX = null;
        state.touchStartY = null;
    });
}

function setupLightboxControls() {
    document.getElementById('lightboxClose').addEventListener('click', closeLightbox);
    lightboxPrevBtn.addEventListener('click', () => findNextSpreadWithItems(-1));
    lightboxNextBtn.addEventListener('click', () => findNextSpreadWithItems(1));
    lightbox.addEventListener('click', (event) => {
        if (event.target === lightbox || event.target === lightboxStage) closeLightbox();
    });
    setupLightboxWheel();
    setupLightboxTouchGestures();
}

function wrapPageImages() { document.querySelectorAll(".page-image").forEach(e => { const t = document.createElement("div"); t.className = "page-image-wrapper", e.parentNode.insertBefore(t, e), t.appendChild(e) }) }

function pauseAllOverlays() {
    if (overlayLoadTimer) { clearTimeout(overlayLoadTimer); overlayLoadTimer = null; }
    if (overlayNextPreloadTimer) { clearTimeout(overlayNextPreloadTimer); overlayNextPreloadTimer = null; }
    document.querySelectorAll('.media-overlay').forEach(vid => {
        vid.pause();
    });
}

function resumeCurrentOverlays() {
    const currentIntSpread = Math.round(parseFloat(slider.value));
    loadMediaOverlaysForSpread(currentIntSpread);
}

function ensureOverlayVideo(spreadIndex, side, src, shouldPlay) {
    const targetSelector = side === 'right'
        ? `#p${spreadIndex} .front .page-image-wrapper`
        : `#p${spreadIndex - 1} .back .page-image-wrapper`;
    const container = document.querySelector(targetSelector);
    if (!container) return null;

    let vid = container.querySelector('.media-overlay');
    if (!vid) {
        vid = createCrossBrowserVideo(src, false, shouldPlay, false);
        vid.classList.add('media-overlay');
        vid.dataset.spread = String(spreadIndex);
        if (!shouldPlay) {
            vid.autoplay = false;
            vid.loop = true;
        }
        container.appendChild(vid);
    } else if (shouldPlay) {
        vid.play().catch(() => {});
    }
    return vid;
}

function scheduleMediaOverlaysForSpread(currentIntSpread) {
    if (!location.href.includes('/book/') && !location.href.includes('bookengine.html')) return;

    // 1. Okamžitě pozastavíme overlaye mimo aktuální spread a uvolníme vzdálené (> 2 spready daleko)
    document.querySelectorAll('.media-overlay').forEach(vid => {
        const vidSpread = parseInt(vid.dataset.spread, 10);
        if (vidSpread === currentIntSpread) {
            if (!lightbox.classList.contains('show')) {
                vid.play().catch(() => {});
            }
        } else if (Math.abs(vidSpread - currentIntSpread) > 2) {
            vid.pause();
            vid.removeAttribute('src');
            vid.load();
            vid.remove();
        } else {
            vid.pause();
        }
    });

    // 2. Debounce načítání, aby rychlé přejíždění sliderem nespouštělo stahování všech stránek
    if (overlayLoadTimer) clearTimeout(overlayLoadTimer);
    if (overlayNextPreloadTimer) clearTimeout(overlayNextPreloadTimer);

    overlayLoadTimer = setTimeout(() => {
        if (!lightbox.classList.contains('show')) {
            loadMediaOverlaysForSpread(currentIntSpread);
        }
    }, 150);
}

function loadMediaOverlaysForSpread(currentIntSpread) {
    if (!location.href.includes('/book/') && !location.href.includes('bookengine.html')) return;
    if (lightbox.classList.contains('show')) return;

    // Prioritně načteme a spustíme jen aktuální spread
    const currentConfig = mediaOverlays[currentIntSpread];
    if (currentConfig) {
        if (currentConfig.left) ensureOverlayVideo(currentIntSpread, 'left', currentConfig.left, true);
        if (currentConfig.right) ensureOverlayVideo(currentIntSpread, 'right', currentConfig.right, true);
    }

    // Sousední následující spread přednačteme na pozadí až s lehkým zpožděním (pozastavený)
    if (overlayNextPreloadTimer) clearTimeout(overlayNextPreloadTimer);
    overlayNextPreloadTimer = setTimeout(() => {
        if (lightbox.classList.contains('show')) return;
        const nextSpread = currentIntSpread + 1;
        const nextConfig = mediaOverlays[nextSpread];
        if (nextConfig) {
            if (nextConfig.left) ensureOverlayVideo(nextSpread, 'left', nextConfig.left, false);
            if (nextConfig.right) ensureOverlayVideo(nextSpread, 'right', nextConfig.right, false);
        }
    }, 600);
}

// =================================================================
//  RYCHLÝ PRELOADER (ČEKÁ JEN NA VIDITELNÉ ÚVODNÍ STRÁNKY)
// =================================================================

function startPreloader(initialSpread, onComplete) {
    const loader = document.getElementById('site-loader');
    const progressBar = document.getElementById('progress-bar');
    const progressText = document.getElementById('progress-percentage');

    // Načteme jen úvodní/cílový spread a nejbližší okolí — zbytek řeší lazy-loading v managePageLoading()
    const priorityImages = [];
    const instructionImg = document.querySelector('#instruction-page img');
    if (instructionImg) priorityImages.push(instructionImg);

    const startIdx = Math.max(0, initialSpread - 1);
    const endIdx = Math.min(papers.length - 1, initialSpread + 2);
    for (let i = startIdx; i <= endIdx; i++) {
        papers[i].querySelectorAll('img').forEach(img => priorityImages.push(img));
    }

    const totalAssets = priorityImages.length;
    let loadedAssets = 0;

    if (totalAssets === 0) {
        finishLoading();
        return;
    }

    const safetyTimeout = setTimeout(() => {
        console.warn("Preloader timeout - vynucené spuštění");
        finishLoading();
    }, 3000);

    function updateProgress() {
        loadedAssets++;
        const percent = Math.round((loadedAssets / totalAssets) * 100);

        if (progressBar) progressBar.style.width = percent + '%';
        if (progressText) progressText.innerText = percent + '%';

        if (loadedAssets >= totalAssets) {
            clearTimeout(safetyTimeout);
            finishLoading();
        }
    }

    function finishLoading() {
        if (loader.classList.contains('loaded')) return;

        if (progressBar) progressBar.style.width = '100%';
        if (progressText) progressText.innerText = '100%';

        setTimeout(() => {
            loader.classList.add('loaded');
            if (onComplete) onComplete();
        }, 200);
    }

    priorityImages.forEach(asset => {
        if (asset.dataset.src) {
            asset.src = asset.dataset.src;
            asset.removeAttribute('data-src');
        }
        if (asset.complete && asset.naturalHeight !== 0) {
            updateProgress();
        } else {
            asset.onload = updateProgress;
            asset.onerror = updateProgress;
        }
    });
}

function main() {
    const hash = location.hash;
    let initialSpread = 0;
    let activeNavID = 'portfolio';

    if (hash.startsWith('#spread=')) {
        initialSpread = parseInt(hash.substring(8), 10);
        if (isNaN(initialSpread)) initialSpread = 0;
    }

    activeNavID = SPREAD_TO_NAV_ID_MAP[initialSpread] || 'portfolio';
    createNav('../../', activeNavID);

    galleryItems = buttonData
        .filter(item => !item.url)
        .sort((a, b) => a.spread - b.spread);

    const itemSpreads = new Set(galleryItems.map(item => item.spread));
    spreadsWithItems = [...itemSpreads].sort((a, b) => a - b);

    slider.min = 0;
    slider.max = state.maxSpread;

    wrapPageImages();
    setupEventListeners();

    startPreloader(initialSpread, () => {
        if (initialSpread > 0) {
            animateTo(0, initialSpread, 0);
        } else {
            updateBook(0);
            renderButtons(0);
        }
        console.log("Kniha připravena!");
    });
}

document.addEventListener('DOMContentLoaded', main);