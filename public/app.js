class WhereIsMyApp {
    constructor() {
        this.photoRepository = new PhotoRepository();
        this.positionAdapter = new PositionAdapter();
        this.cameraAdapter = new CameraAdapter();
        this.initApp();
    }

    async initApp() {
        // Wire up the buttons first, so the refresh action stays usable even if
        // the database cannot be opened.
        this.setupEventListeners();

        try {
            await this.photoRepository.init();
        } catch (error) {
            console.error('Storage initialization failed:', error);
            this.updateStatus('Storage unavailable. Photos cannot be saved on this device.');
            return;
        }

        this.loadPhotos();
        this.startCamera();
    }


    setupEventListeners() {
        document.getElementById('captureBtn').addEventListener('click', () => this.capturePhoto());
        document.getElementById('startCameraBtn').addEventListener('click', () => this.startCamera());
        document.getElementById('refreshBtn').addEventListener('click', () => this.refreshApp());
    }

    async startCamera() {
        try {
            this.updateStatus('Starting camera...');
            const stream = await this.cameraAdapter.startCamera();

            const video = document.getElementById('video');
            video.srcObject = stream;

            // Only offer capture once the video really has a frame to draw.
            await this.cameraAdapter.waitForVideoReady(video);

            document.getElementById('startCameraBtn').style.display = 'none';
            document.getElementById('captureBtn').style.display = 'block';
            this.updateStatus('Camera ready. Tap capture to take photo.');
        } catch (error) {
            this.updateStatus(error.message);
            document.getElementById('startCameraBtn').style.display = 'block';
            document.getElementById('captureBtn').style.display = 'none';
        }
    }


    async capturePhoto() {
        try {
            this.updateStatus('Capturing photo...');
            
            const video = document.getElementById('video');
            const canvas = document.getElementById('canvas');
            
            const imageDataURL = this.cameraAdapter.capturePhoto(video, canvas);
            
            let coordinates = null;
            try {
                coordinates = await this.positionAdapter.getCurrentPosition();
            } catch (error) {
                console.warn('Could not get location:', error.message);
            }
            
            const photoData = {
                image: imageDataURL,
                coordinates: coordinates,
                timestamp: Date.now(),
                formattedDate: new Date().toLocaleString()
            };
            
            await this.photoRepository.save(photoData);
            this.loadPhotos();
            this.updateStatus('Photo captured!');
            
        } catch (error) {
            console.error('Capture error:', error);
            this.updateStatus(`Error capturing photo: ${error.message || 'Please try again.'}`);
        }
    }


    async loadPhotos() {
        try {
            const photos = await this.photoRepository.getAll();
            this.displayPhotos(photos);
        } catch (error) {
            console.error('Error loading photos:', error);
        }
    }


    displayPhotos(photos) {
        const photoList = document.getElementById('photoList');
        
        if (photos.length === 0) {
            photoList.innerHTML = '<p class="empty-state">No photos captured yet</p>';
            return;
        }

        photoList.innerHTML = photos.map(photo => `
            <div class="photo-item" data-id="${photo.id}">
                <img src="${photo.image}" alt="Captured photo" class="photo-thumbnail">
                <div class="photo-info">
                    <div class="photo-date">${photo.formattedDate}</div>
                    ${photo.coordinates ? `
                        <div class="photo-coordinates">
                            📍 ${photo.coordinates.latitude.toFixed(6)}, ${photo.coordinates.longitude.toFixed(6)}
                        </div>
                        <div class="photo-accuracy">Accuracy: ±${Math.round(photo.coordinates.accuracy)}m</div>
                        <div class="photo-actions">
                            <button onclick="app.openInMaps(${photo.coordinates.latitude}, ${photo.coordinates.longitude})">
                                🗺️ Open in Maps
                            </button>
                            <button onclick="app.deletePhoto(${photo.id})" class="delete-btn">
                                🗑️ Delete
                            </button>
                        </div>
                    ` : `
                        <div class="photo-coordinates">📍 Location disabled</div>
                        <div class="photo-actions">
                            <button onclick="app.deletePhoto(${photo.id})" class="delete-btn">
                                🗑️ Delete
                            </button>
                        </div>
                    `}
                </div>
            </div>
        `).join('');
    }

    openInMaps(lat, lng) {
        const url = `https://www.google.com/maps?q=${lat},${lng}`;
        window.open(url, '_blank');
    }

    async deletePhoto(id) {
        if (!confirm('Delete this photo?')) return;
        
        try {
            await this.photoRepository.delete(id);
            
            this.loadPhotos();
            this.updateStatus('Photo deleted');
        } catch (error) {
            console.error('Delete error:', error);
            this.updateStatus('Error deleting photo');
        }
    }

    // Drops every cache entry and re-checks the service worker script, so the
    // next load is guaranteed to come from the network. Saved photos live in
    // IndexedDB and are not affected.
    async refreshApp() {
        this.updateStatus('Clearing cached files...');

        try {
            if ('caches' in window) {
                const cacheNames = await caches.keys();
                await Promise.all(cacheNames.map(name => caches.delete(name)));
            }

            if ('serviceWorker' in navigator) {
                const registration = await navigator.serviceWorker.getRegistration();
                if (registration) {
                    try {
                        await registration.update();
                    } catch (error) {
                        // Offline, or the script is unchanged - reloading is still worthwhile.
                        console.warn('Service worker update check failed:', error);
                    }
                }
            }

            this.cameraAdapter.stopCamera();
            this.updateStatus('Cache cleared. Reloading...');
            setTimeout(() => location.reload(), 400);
        } catch (error) {
            console.error('Cache invalidation failed:', error);
            this.updateStatus('Could not clear the cache. Please try again.');
        }
    }

    updateStatus(message) {
        const status = document.getElementById('status');
        status.textContent = message;
        status.className = 'status show';
        
        setTimeout(() => {
            status.className = 'status';
        }, 3000);
    }
}

const app = new WhereIsMyApp();

if ('serviceWorker' in navigator) {
    window.addEventListener('load', async () => {
        try {
            await navigator.serviceWorker.register('sw.js');
            console.log('Service Worker registered');
        } catch (error) {
            console.log('Service Worker registration failed:', error);
        }
    });
}