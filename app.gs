// app.gs

/**
 * Retorna todo o código JavaScript do lado do cliente como uma string.
 * Este conteúdo será injetado em uma tag <script> no HTML.
 * @returns {string} O código JavaScript do cliente.
 */
function getClientSideJs() {
  return `
<script>
// =========================
// Código cliente consolidado (extraído de index.html)
// =========================

// -------------------------
// Resilience helpers: resource fallback and defensive guards
// -------------------------
(function(){
    if (window.__SIGTE_RESILIENCE_INSTALLED__) return;
    window.__SIGTE_RESILIENCE_INSTALLED__ = true;

    function swapResource(el, fallbackUrl) {
        if (!el || !fallbackUrl) return false;
        try {
            var tag = el.tagName && el.tagName.toLowerCase();
            if (tag === 'link') {
                var newLink = document.createElement('link');
                newLink.rel = 'stylesheet';
                newLink.href = fallbackUrl;
                newLink.crossOrigin = 'anonymous';
                newLink.onload = function(){ console.info('Fallback stylesheet loaded:', fallbackUrl); };
                newLink.onerror = function(){ console.error('Failed loading fallback stylesheet:', fallbackUrl); };
                el.parentNode.insertBefore(newLink, el.nextSibling);
                el.setAttribute('data-fallback-tried','true');
            } else if (tag === 'script') {
                var newScript = document.createElement('script');
                newScript.src = fallbackUrl;
                newScript.defer = true;
                newScript.crossOrigin = 'anonymous';
                newScript.onload = function(){ console.info('Fallback script loaded:', fallbackUrl); };
                newScript.onerror = function(){ console.error('Failed loading fallback script:', fallbackUrl); };
                el.parentNode.insertBefore(newScript, el.nextSibling);
                el.setAttribute('data-fallback-tried','true');
            }
            return true;
        } catch(e){
            console.error('swapResource error', e);
            return false;
        }
    }

    window.addEventListener('error', function(e){
        try {
            var target = e.target || e.srcElement;
            if (!target) return;
            var tag = target.tagName && target.tagName.toLowerCase();
            if (tag === 'script' || tag === 'link') {
                var fb = target.getAttribute && (target.getAttribute('data-fallback') || target.dataset && target.dataset.fallback);
                if (fb && !target.getAttribute('data-fallback-tried')) {
                    swapResource(target, fb);
                }
            }
        } catch (err) {
            console.error('resilience error handler', err);
        }
    }, true);

    window.addEventListener('load', function(){
        try {
            Array.prototype.slice.call(document.querySelectorAll('link[data-fallback], script[data-fallback]')).forEach(function(el){
                try {
                    var tag = el.tagName && el.tagName.toLowerCase();
                    if (tag === 'link') {
                        var failed = false;
                        try {
                            if (!el.sheet) failed = true;
                        } catch (err) {
                            failed = true;
                        }
                        if (failed && !el.getAttribute('data-fallback-tried')) {
                            var fb = el.getAttribute('data-fallback');
                            if (fb) swapResource(el, fb);
                        }
                    } else if (tag === 'script') {
                        if (!el.dataset.loaded && !el.getAttribute('data-fallback-tried')) {
                            var fb = el.getAttribute('data-fallback');
                            if (fb) swapResource(el, fb);
                        }
                    }
                } catch (err2) {
                    console.warn('post-load check failed for resource', el, err2);
                }
            });
        } catch (e) {
            console.error('resilience post-load error', e);
        }
    });

    document.addEventListener('readystatechange', function(){
        document.querySelectorAll('script[data-fallback]').forEach(function(s){
            if (s.readyState === 'complete' || s.readyState === 'loaded') s.dataset.loaded = '1';
        });
    });

    window.SafeCall = function(fn, ctx){
        return function(){
            try {
                return fn.apply(ctx || null, arguments);
            } catch(e) {
                console.error('SafeCall caught', e);
                if (window.ErrorManager && ErrorManager.handleError) {
                    try { ErrorManager.handleError(e, 'SafeCall', true); } catch(_) {}
                }
            }
        };
    };

    window.__SIGTE_HEARTBEAT__ = window.__SIGTE_HEARTBEAT__ || 0;
    setInterval(function(){
        window.__SIGTE_HEARTBEAT__++;
        if (window.__SIGTE_HEARTBEAT__ > 1000000000) window.__SIGTE_HEARTBEAT__ = 0;
    }, 60 * 1000);
})();

// -------------------------
// Main consolidated application scripts (UIManager, ErrorManager, DataManager, App, etc.)
// This block is the consolidated JavaScript that was originally inline in index.html.
// For readability the code is kept largely unchanged, with defensive guards to avoid errors
// when some backend services (google.script) are not available in preview contexts.
// -------------------------

// ErrorManager: centralized error handling
const ErrorManager = {
    errorQueue: [],
    maxRetries: 3,
    retryDelay: 1000,

    init: function() {
        window.addEventListener('error', (event) => {
            this.handleError(event.error, 'window.error', true);
        });
        window.addEventListener('unhandledrejection', (event) => {
            this.handleError(event.reason, 'unhandledrejection', true);
        });
    },

    handleError: function(error, context = '', silent = false) {
        this.logError(error, context);
        if (!silent) {
            if (error && (error.name === 'NetworkError' || (error.message && error.message.toLowerCase().includes('network')))) {
                this.handleNetworkError(error, context);
            } else if (error && error.name === 'ValidationError') {
                this.handleValidationError(error.message, context);
            } else {
                this.showError(error.message || String(error), 'Erro', {
                    actions: [{
                        text: 'Reportar',
                        action: () => this.showReportDialog(error, context)
                    }]
                });
            }
        }
    },

    logError: function(error, context = '', severity = 'ERROR') {
        const errorData = {
            message: (error && error.toString) ? error.toString() : String(error),
            context: context,
            severity: severity,
            timestamp: new Date().toISOString(),
            userAgent: (navigator && navigator.userAgent) || '',
            url: (window && window.location && window.location.href) || '',
            stack: (error && error.stack) || 'No stack trace available'
        };

        console.error('[' + severity + '][' + context + ']', error);
        this.errorQueue.push(errorData);
        this.processErrorQueue();
    },

    processErrorQueue: async function() {
        if (this.errorQueue.length === 0 || this.isProcessing) return;
        this.isProcessing = true;

        while (this.errorQueue.length > 0) {
            const errorData = this.errorQueue.shift();
            try {
                if (typeof SigTE !== 'undefined' && SigTE.makeRequest) {
                    await SigTE.makeRequest('system.logError', errorData);
                }
            } catch (e) {
                console.warn('Failed to log error to backend:', e);
                if (!errorData.retryCount) errorData.retryCount = 0;
                if (errorData.retryCount < this.maxRetries) {
                    errorData.retryCount++;
                    setTimeout(() => this.errorQueue.push(errorData), this.retryDelay);
                }
            }
        }

        this.isProcessing = false;
    },

    showError: function(message, title = 'Erro', options = {}) {
        const errorId = 'error_' + Date.now();
        UIManager.showToast(title + ': ' + message, 'error', { id: errorId, duration: options.duration || 5000, persistent: options.persistent || false });
        return errorId;
    },

    showWarning: function(message, title = 'Atenção', options = {}) {
        UIManager.showToast(title + ': ' + message, 'warning', options);
    },

    showSuccess: function(message, title = 'Sucesso', options = {}) {
        UIManager.showToast(title + ': ' + message, 'success', options);
    },

    handleNetworkError: function(error, context = '') {
        this.logError(error, context, 'NETWORK');
        if (navigator.onLine === false) {
            this.showError('Sem conexão com a internet. Verifique sua conexão.', 'Erro de Conexão', {
                persistent: true,
                actions: [{ text: 'Tentar Novamente', action: () => window.location.reload() }]
            });
        } else {
            this.showError('Erro de comunicação com o servidor. Tente novamente.', 'Erro de Rede', {
                actions: [{ text: 'Tentar Novamente', action: () => window.location.reload() }]
            });
        }
    },

    handleValidationError: function(errors, context = '') {
        this.logError(new Error('Validation failed: ' + JSON.stringify(errors)), context, 'VALIDATION');
        if (Array.isArray(errors)) {
            const message = errors.join('\n• ');
            this.showError('Corrija os seguintes problemas:\n• ' + message, 'Erro de Validação');
        } else {
            this.showError(errors, 'Erro de Validação');
        }
    },

    handleServerError: function(error, context = '') {
        this.logError(error, context, 'SERVER');
        this.showError('Erro interno do servidor. Nossa equipe foi notificada.', 'Erro do Servidor', {
            actions: [{ text: 'Reportar Problema', action: () => this.showReportDialog(error, context) }]
        });
    },

    showReportDialog: function(error, context) {
        try {
            const modal = document.createElement('div');
            modal.className = 'modal fade';
            modal.id = 'error-report-modal-' + Date.now();
            modal.innerHTML = '<div class="modal-dialog">' +
                '<div class="modal-content">' +
                '<div class="modal-header">' +
                '<h5 class="modal-title">Reportar Problema</h5>' +
                '<button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close"></button>' +
                '</div>' +
                '<div class="modal-body">' +
                '<p>Descreva o que você estava fazendo quando o erro ocorreu:</p>' +
                '<textarea class="form-control" id="errorDescription" rows="4" placeholder="Ex: Estava tentando cadastrar um novo aluno..."></textarea>' +
                '<small class="text-muted mt-2 d-block">Informações técnicas serão incluídas automaticamente.</small>' +
                '</div>' +
                '<div class="modal-footer">' +
                '<button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Cancelar</button>' +
                '<button type="button" class="btn btn-primary" id="btnSubmitReport">Enviar Relatório</button>' +
                '</div>' +
                '</div>' +
                '</div>';
            document.body.appendChild(modal);
            const modalInstance = new bootstrap.Modal(modal);
            const submitBtn = modal.querySelector('#btnSubmitReport');
            submitBtn.addEventListener('click', () => {
                this.submitReport(error, context, modalInstance);
            });
            modalInstance.show();
            modal.addEventListener('hidden.bs.modal', () => modal.remove());
        } catch(e) {
            console.error('Failed to show report dialog', e);
        }
    },

    submitReport: function(error, context, modalInstance) {
        try {
            const modalRoot = modalInstance._element;
            const userDescription = modalRoot.querySelector('#errorDescription')?.value || 'Nenhuma descrição fornecida.';
            const timestamp = new Date().toISOString();

            const safeError = (error && typeof error === 'object') ? {
                name: error.name || 'Error',
                message: error.message || String(error),
                stack: error.stack || null,
            } : { message: String(error) };

            const payload = {
                error: safeError,
                context: context,
                userDescription: userDescription,
                timestamp: timestamp
            };

            if (typeof SigTE !== 'undefined' && SigTE.makeRequest) {
                SigTE.makeRequest('system.reportError', payload).then(response => {
                    if (response && response.success) {
                        UIManager.showToast('Relatório enviado com sucesso. Agradecemos a sua colaboração!', 'success');
                    } else {
                        UIManager.showToast('Falha ao enviar relatório', 'error');
                    }
                }).catch(err => {
                    UIManager.showToast('Erro ao enviar relatório: ' + (err.message || err), 'error');
                }).finally(() => {
                    if (modalInstance) modalInstance.hide();
                });
            } else if (typeof google !== 'undefined' && google.script && google.script.run) {
                google.script.run.withSuccessHandler(function(response){
                    if (response && response.success) {
                        UIManager.showToast('Relatório enviado com sucesso. Agradecemos a sua colaboração!', 'success');
                    } else {
                        UIManager.showToast('Falha ao enviar relatório', 'error');
                    }
                }).withFailureHandler(function(err){
                    UIManager.showToast('Erro ao enviar relatório: ' + (err.message || err), 'error');
                }).processAction('system.reportError', payload);
                if (modalInstance) modalInstance.hide();
            } else {
                console.warn('No backend available to submit report', payload);
                UIManager.showToast('Serviço de envio não disponível', 'warning');
                if (modalInstance) modalInstance.hide();
            }
        } catch(e) {
            console.error('submitReport error', e);
            if (modalInstance) modalInstance.hide();
        }
    },

    wrapSync: function(fn, context = '') {
        return function(...args) {
            try {
                return fn.apply(this, args);
            } catch (error) {
                try {
                    if (typeof ErrorManager !== 'undefined' && ErrorManager.handleError) {
                        ErrorManager.handleError(error, context || 'wrapSync', true);
                    } else {
                        console.error('[wrapSync]', context, error);
                    }
                } catch (inner) {
                    console.error('Erro ao tratar exceção em wrapSync', inner);
                }
                throw error;
            }
        };
    },

    wrapAsync: function(asyncFunction, context = '') {
        return async (...args) => {
            try {
                return await asyncFunction.apply(this, args);
            } catch (error) {
                this.logError(error, context);
                throw error;
            }
        };
    }
};

// UIManager: simplified toast/loader utilities used across the app
const UIManager = {
    toastContainer: null,
    init: function() {
        this.toastContainer = document.getElementById('toast-container');
        if (!this.toastContainer) {
            this.toastContainer = document.createElement('div');
            this.toastContainer.id = 'toast-container';
            this.toastContainer.className = 'toast-container position-fixed top-0 end-0 p-3';
            this.toastContainer.style.zIndex = '9999';
            document.body.appendChild(this.toastCo
(Content truncated due to size limit. Use page ranges or line ranges to read remaining content)