import { API_BASE_URL } from '../shared/config.js';

function formatFileSize(bytes) {
    if (!bytes) return '0 B';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

document.addEventListener('DOMContentLoaded', () => {
    const uploadForm = document.getElementById('uploadForm');
    if (!uploadForm) return;

    const dropZone = document.getElementById('dropZone');
    const fileInput = document.getElementById('templateFile');
    const fileTxt = document.getElementById('fileSelectedTxt');

    const imgDropZone = document.getElementById('imageDropZone');
    const imgInput = document.getElementById('imageFile');
    const imgTxt = document.getElementById('imgSelectedTxt');

    const livePreview = document.getElementById('uploadLivePreview');
    const progressWrap = document.getElementById('uploadProgressWrap');
    const progressBar = document.getElementById('uploadProgressBar');
    const progressText = document.getElementById('uploadProgressText');
    const progressPct = document.getElementById('uploadProgressPct');

    let previewObjectUrl = null;

    const updateLivePreview = () => {
        if (!livePreview) return;
        const tplFile = fileInput.files?.[0];
        const imgFile = imgInput.files?.[0];
        if (!tplFile && !imgFile) {
            livePreview.style.display = 'none';
            livePreview.innerHTML = '';
            return;
        }
        if (previewObjectUrl) {
            URL.revokeObjectURL(previewObjectUrl);
            previewObjectUrl = null;
        }

        const previewSource = imgFile || (tplFile && tplFile.type.startsWith('image/') ? tplFile : null);
        let mediaHtml = `<div class="upload-preview-badge"><i class="ph-bold ph-file-text"></i></div>`;
        if (previewSource) {
            previewObjectUrl = URL.createObjectURL(previewSource);
            mediaHtml = `<img src="${previewObjectUrl}" alt="Selected preview" class="upload-preview-thumb">`;
        }

        const fileName = tplFile?.name || imgFile?.name || 'Selected file';
        const fileSize = formatFileSize(tplFile?.size || imgFile?.size || 0);
        const ext = fileName.includes('.') ? fileName.split('.').pop().toUpperCase() : 'FILE';

        livePreview.innerHTML = `
            ${mediaHtml}
            <div class="upload-preview-meta">
                <div class="upload-preview-name">${fileName}</div>
                <div class="upload-preview-sub">${ext} &bull; ${fileSize}${imgFile ? ` &bull; Thumbnail: ${imgFile.name}` : ''}</div>
            </div>
        `;
        livePreview.style.display = 'flex';
    };

    const setupDropZone = (dz, input, txtEle) => {
        ['dragenter', 'dragover', 'dragleave', 'drop'].forEach((evt) => {
            dz.addEventListener(evt, (e) => e.preventDefault());
        });
        dz.addEventListener('dragover', () => dz.classList.add('dragover'));
        dz.addEventListener('dragleave', () => dz.classList.remove('dragover'));
        dz.addEventListener('drop', (e) => {
            dz.classList.remove('dragover');
            if (e.dataTransfer.files.length) {
                input.files = e.dataTransfer.files;
                txtEle.innerText = `Selected: ${input.files[0].name}`;
                txtEle.style.display = 'block';
                updateLivePreview();
            }
        });
        dz.addEventListener('click', () => input.click());
        dz.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                input.click();
            }
        });
        input.addEventListener('change', () => {
            if (input.files.length) {
                txtEle.innerText = `Selected: ${input.files[0].name}`;
                txtEle.style.display = 'block';
                updateLivePreview();
            }
        });
    };

    setupDropZone(dropZone, fileInput, fileTxt);
    setupDropZone(imgDropZone, imgInput, imgTxt);

    uploadForm.addEventListener('submit', async (e) => {
        e.preventDefault();

        const token = localStorage.getItem('token');
        if (!token) {
            window.showToast('Please sign in to upload templates.', 'error');
            return;
        }

        const file = fileInput.files?.[0];
        if (!file) {
            window.showToast('Please select a template file to upload.', 'error');
            return;
        }

        const btn = document.getElementById('submitBtn');
        const originalHtml = btn.innerHTML;
        btn.innerHTML = '<i class="ph-bold ph-spinner"></i> Publishing...';
        btn.disabled = true;

        if (progressWrap) {
            progressWrap.style.display = 'block';
            progressBar.style.width = '8%';
            progressText.textContent = `Uploading ${file.name}...`;
            progressPct.textContent = '8%';
        }

        try {
            const formData = new FormData(uploadForm);
            const finalData = new FormData();
            finalData.append('file', file);
            if (imgInput.files?.length > 0) {
                finalData.append('image', imgInput.files[0]);
            }
            finalData.append('title', formData.get('title'));
            finalData.append('category', formData.get('category'));
            finalData.append('description', formData.get('description'));

            await new Promise((resolve, reject) => {
                const xhr = new XMLHttpRequest();
                xhr.open('POST', `${API_BASE_URL}/templates`);
                xhr.setRequestHeader('Authorization', `Bearer ${token}`);
                xhr.upload.onprogress = (ev) => {
                    if (ev.lengthComputable && progressWrap) {
                        const pct = Math.min(99, Math.max(8, Math.round((ev.loaded / ev.total) * 100)));
                        progressBar.style.width = `${pct}%`;
                        progressPct.textContent = `${pct}%`;
                    }
                };
                xhr.onload = () => {
                    let data = {};
                    try { data = JSON.parse(xhr.responseText || '{}'); } catch {}
                    if (xhr.status >= 200 && xhr.status < 300) {
                        if (progressWrap) {
                            progressBar.style.width = '100%';
                            progressPct.textContent = '100%';
                            progressText.textContent = 'Published!';
                        }
                        resolve(data);
                    } else {
                        reject(new Error(data.message || `Upload failed (${xhr.status})`));
                    }
                };
                xhr.onerror = () => reject(new Error('Network error during upload. Check your connection and retry.'));
                xhr.send(finalData);
            });

            window.showToast('Template published successfully!', 'success');
            setTimeout(() => { window.location.href = 'explore.html'; }, 1200);
        } catch (err) {
            if (progressWrap) {
                progressText.textContent = err.message || 'Upload failed';
            }
            window.showToast(err.message || 'Upload failed', 'error');
        } finally {
            btn.innerHTML = originalHtml;
            btn.disabled = false;
        }
    });
});
