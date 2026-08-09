class CameraAdapter {
    constructor() {
        this.stream = null;
        this.constraints = {
            video: {
                facingMode: 'environment',
                width: { ideal: 1280 },
                height: { ideal: 720 }
            }
        };
    }

    async startCamera() {
        // Release a previous stream so restarting does not leak camera tracks.
        this.stopCamera();

        try {
            this.stream = await navigator.mediaDevices.getUserMedia(this.constraints);
            return this.stream;
        } catch (error) {
            console.error('Camera error:', error);
            throw new Error('Camera access denied. Please enable camera permissions.');
        }
    }

    stopCamera() {
        if (this.stream) {
            this.stream.getTracks().forEach(track => track.stop());
            this.stream = null;
        }
    }

    isVideoReady(videoElement) {
        return videoElement.readyState >= 2 // HAVE_CURRENT_DATA
            && videoElement.videoWidth > 0
            && videoElement.videoHeight > 0;
    }

    // Resolves once the video element actually has a frame to draw. Until then
    // videoWidth/videoHeight are 0 and any capture would produce an empty image.
    waitForVideoReady(videoElement, timeout = 10000) {
        return new Promise((resolve, reject) => {
            if (this.isVideoReady(videoElement)) {
                resolve();
                return;
            }

            const cleanup = () => {
                videoElement.removeEventListener('loadeddata', onLoadedData);
                clearTimeout(timer);
            };

            const onLoadedData = () => {
                if (!this.isVideoReady(videoElement)) {
                    return;
                }
                cleanup();
                resolve();
            };

            const timer = setTimeout(() => {
                cleanup();
                reject(new Error('Camera did not deliver a picture. Tap start camera to retry.'));
            }, timeout);

            videoElement.addEventListener('loadeddata', onLoadedData);
        });
    }

    capturePhoto(videoElement, canvasElement) {
        const ctx = canvasElement.getContext('2d');

        canvasElement.width = videoElement.videoWidth;
        canvasElement.height = videoElement.videoHeight;
        ctx.drawImage(videoElement, 0, 0);

        const imageDataURL = canvasElement.toDataURL('image/jpeg', 0.8);

        // A canvas with a zero width or height renders to the literal string
        // 'data:,'. Fail loudly instead of storing an unusable photo.
        if (!imageDataURL || imageDataURL === 'data:,') {
            throw new Error('Camera is not ready yet. Please wait a moment and try again.');
        }

        return imageDataURL;
    }

    setConstraints(newConstraints) {
        this.constraints = { ...this.constraints, ...newConstraints };
    }
}
