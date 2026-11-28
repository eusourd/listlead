/* =================================
   1. CONSTANTS
================================= */

const STORAGE_KEY = "lead-manager-leads";

const LEAD_STATUS = Object.freeze({
    FOUND: "found",
    ANALYZED: "analyzed",
    CONTACTED: "contacted",
    RESPONDED: "responded",
    INTERESTED: "interested",
    PROPOSAL: "proposal",
    CLOSED: "closed",
    LOST: "lost"
});

/* Ordem do funil + rótulo exibido na interface (pt-BR). */
const STATUS_OPTIONS = Object.freeze([
    { value: LEAD_STATUS.FOUND, label: "Encontrado" },
    { value: LEAD_STATUS.ANALYZED, label: "Analisado" },
    { value: LEAD_STATUS.CONTACTED, label: "Contatado" },
    { value: LEAD_STATUS.RESPONDED, label: "Respondeu" },
    { value: LEAD_STATUS.INTERESTED, label: "Interessado" },
    { value: LEAD_STATUS.PROPOSAL, label: "Proposta enviada" },
    { value: LEAD_STATUS.CLOSED, label: "Fechado" },
    { value: LEAD_STATUS.LOST, label: "Perdido" }
]);

const LEAD_SOURCE = Object.freeze({
    GOOGLE_MAPS: "google_maps",
    INSTAGRAM: "instagram",
    WHATSAPP: "whatsapp",
    REFERRAL: "referral",
    OTHER: "other"
});

const SOURCE_OPTIONS = Object.freeze([
    { value: LEAD_SOURCE.GOOGLE_MAPS, label: "Google Maps" },
    { value: LEAD_SOURCE.INSTAGRAM, label: "Instagram" },
    { value: LEAD_SOURCE.WHATSAPP, label: "WhatsApp" },
    { value: LEAD_SOURCE.REFERRAL, label: "Indicação" },
    { value: LEAD_SOURCE.OTHER, label: "Outros" }
]);

const INITIAL_STATUS = LEAD_STATUS.FOUND;
const FINISHED_STATUSES = Object.freeze([LEAD_STATUS.CLOSED, LEAD_STATUS.LOST]);

const LEAD_TEXT_FIELDS = Object.freeze([
    "company",
    "niche",
    "contactName",
    "whatsapp",
    "instagram",
    "website",
    "source",
    "notes"
]);

const REQUIRED_FIELDS = Object.freeze({
    company: "Informe o nome da empresa.",
    niche: "Informe o nicho de atuação.",
    source: "Selecione a origem do lead."
});

const FIELD_LIMITS = Object.freeze({
    company: 120,
    niche: 80,
    contactName: 80,
    whatsapp: 20,
    instagram: 60,
    website: 200,
    notes: 1000
});

const APP_CONFIG = Object.freeze({
    toastDuration: 3200,
    whatsappMinDigits: 10,
    whatsappMaxDigits: 15,
    locale: "pt-BR",
    downloadCleanupDelay: 1000
});

const INSTAGRAM_PATTERN = /^[a-z0-9._]{1,30}$/i;

/* Valor especial do filtro: é uma opção da interface, nunca o status de um lead. */
const STATUS_FILTER_ALL = "all";

const EXPORT_FILE_PREFIX = "lead-manager";

const EXPORT_FORMATS = Object.freeze({
    txt: { extension: "txt", mime: "text/plain;charset=utf-8" },
    csv: { extension: "csv", mime: "text/csv;charset=utf-8" },
    json: { extension: "json", mime: "application/json;charset=utf-8" }
});

/* Colunas do CSV, na ordem do modelo de dados. */
const CSV_HEADERS = Object.freeze([
    "id",
    "company",
    "niche",
    "contactName",
    "whatsapp",
    "instagram",
    "website",
    "source",
    "status",
    "notes",
    "createdAt",
    "updatedAt"
]);

const CSV_BOM = "\uFEFF";
const CSV_FORMULA_PATTERN = /^[=+\-@\t\r]/;

const ICON_PATHS = Object.freeze({
    edit: "M4 20h4L18.5 9.5a2.1 2.1 0 0 0-4-4L4 16v4zM13.5 6.5l4 4",
    delete: "M4 7h16M10 11v6M14 11v6M5 7l1 12a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2l1-12M9 7V4h6v3"
});

const STATUS_LABEL_BY_VALUE = new Map(STATUS_OPTIONS.map(({ value, label }) => [value, label]));
const SOURCE_LABEL_BY_VALUE = new Map(SOURCE_OPTIONS.map(({ value, label }) => [value, label]));

const dateFormatter = new Intl.DateTimeFormat(APP_CONFIG.locale, { dateStyle: "short" });

/* Erros de domínio — permitem tratamento específico via instanceof. */
class ValidationError extends Error {
    constructor(errors) {
        super("Dados do lead inválidos.");
        this.name = "ValidationError";
        this.errors = errors;
    }
}

class LeadNotFoundError extends Error {
    constructor(id) {
        super("O lead selecionado não existe mais. A lista foi atualizada.");
        this.name = "LeadNotFoundError";
        this.leadId = id;
    }
}

class StorageError extends Error {
    constructor(message) {
        super(message);
        this.name = "StorageError";
    }
}

class ExportError extends Error {
    constructor(message) {
        super(message);
        this.name = "ExportError";
    }
}

/* =================================
   2. DOM ELEMENTS
================================= */

const elements = Object.freeze({
    alert: document.querySelector("#app-alert"),
    alertMessage: document.querySelector("#app-alert-message"),
    resetStorageButton: document.querySelector("#reset-storage-button"),
    dismissAlertButton: document.querySelector("#dismiss-alert-button"),

    statTotal: document.querySelector("#stat-total"),
    statInProgress: document.querySelector("#stat-in-progress"),
    statClosed: document.querySelector("#stat-closed"),
    statLost: document.querySelector("#stat-lost"),

    searchInput: document.querySelector("#search-input"),
    statusFilter: document.querySelector("#status-filter"),
    exportButton: document.querySelector("#export-button"),
    exportMenu: document.querySelector("#export-menu"),
    addLeadButton: document.querySelector("#add-lead-button"),
    emptyAddButton: document.querySelector("#empty-add-button"),

    leadList: document.querySelector("#lead-list"),
    leadCount: document.querySelector("#lead-count"),
    emptyState: document.querySelector("#empty-state"),
    noResultsState: document.querySelector("#no-results-state"),
    noResultsText: document.querySelector("#no-results-text"),
    clearFiltersButton: document.querySelector("#clear-filters-button"),

    leadDialog: document.querySelector("#lead-dialog"),
    leadDialogTitle: document.querySelector("#lead-dialog-title"),
    leadForm: document.querySelector("#lead-form"),
    formErrors: document.querySelector("#form-errors"),
    sourceSelect: document.querySelector("#field-source"),

    confirmDialog: document.querySelector("#confirm-dialog"),
    confirmTitle: document.querySelector("#confirm-dialog-title"),
    confirmMessage: document.querySelector("#confirm-dialog-message"),
    confirmButton: document.querySelector("#confirm-dialog button[value='confirm']"),

    toast: document.querySelector("#toast")
});

/* =================================
   3. STATE
================================= */

const state = {
    leads: [],
    searchTerm: "",
    statusFilter: STATUS_FILTER_ALL,
    editingLeadId: null,
    isStorageLocked: false,
    toastTimeoutId: null
};

/* =================================
   4. STORAGE
================================= */

const getStorage = () => {
    try {
        const { localStorage } = window;
        return localStorage ?? null;
    } catch {
        return null;
    }
};

function parseLeads(rawData) {
    try {
        return { ok: true, data: JSON.parse(rawData) };
    } catch {
        return { ok: false, data: null };
    }
}

function validateStoredData(data) {
    return Array.isArray(data) && data.every(isValidLead) && hasUniqueIds(data);
}

/**
 * Carrega os leads persistidos.
 * Retorna sempre um objeto { ok, leads, error } — nunca lança exceções.
 */
function loadLeads() {
    const storage = getStorage();

    if (!storage) {
        return {
            ok: false,
            leads: [],
            error: "O armazenamento local do navegador está indisponível. Os dados não poderão ser salvos nesta sessão.",
            canReset: false
        };
    }

    let rawData;
    try {
        rawData = storage.getItem(STORAGE_KEY);
    } catch {
        return {
            ok: false,
            leads: [],
            error: "Não foi possível ler os dados salvos no navegador.",
            canReset: false
        };
    }

    if (rawData === null) {
        return { ok: true, leads: [] };
    }

    const parsed = parseLeads(rawData);

    if (!parsed.ok || !validateStoredData(parsed.data)) {
        return {
            ok: false,
            leads: [],
            error: "Os dados salvos estão corrompidos ou em formato inválido. Eles foram preservados e nenhuma alteração será gravada até que você decida apagá-los.",
            canReset: true
        };
    }

    return { ok: true, leads: parsed.data };
}

function saveLeads(leads) {
    const storage = getStorage();

    if (!storage) {
        throw new StorageError("O armazenamento local está indisponível. A alteração não foi salva.");
    }

    try {
        storage.setItem(STORAGE_KEY, JSON.stringify(leads));
    } catch {
        throw new StorageError("Não foi possível salvar os dados. O armazenamento do navegador pode estar cheio ou bloqueado.");
    }
}

function clearStoredLeads() {
    try {
        getStorage()?.removeItem(STORAGE_KEY);
        return true;
    } catch {
        return false;
    }
}

/* =================================
   5. VALIDATION
================================= */

const isPlainObject = (value) =>
    typeof value === "object" && value !== null && !Array.isArray(value);

const isNonEmptyString = (value) => typeof value === "string" && value.trim().length > 0;

const isValidStatus = (status) => STATUS_LABEL_BY_VALUE.has(status);

const isValidSource = (source) => SOURCE_LABEL_BY_VALUE.has(source);

const isValidStatusFilter = (value) => value === STATUS_FILTER_ALL || isValidStatus(value);

const isValidIsoDate = (value) =>
    typeof value === "string" && !Number.isNaN(Date.parse(value)) && value.includes("T");

const toTrimmedString = (value) => (typeof value === "string" ? value.trim() : "");

const hasUniqueIds = (leads) => new Set(leads.map(({ id }) => id)).size === leads.length;

/** Validação estrutural completa de um lead (usada nos dados do LocalStorage). */
function isValidLead(lead) {
    if (!isPlainObject(lead)) return false;

    const hasValidTextFields = LEAD_TEXT_FIELDS.every((field) => typeof lead[field] === "string");

    return (
        hasValidTextFields &&
        isNonEmptyString(lead.id) &&
        isNonEmptyString(lead.company) &&
        isNonEmptyString(lead.niche) &&
        isValidSource(lead.source) &&
        isValidStatus(lead.status) &&
        isValidIsoDate(lead.createdAt) &&
        isValidIsoDate(lead.updatedAt) &&
        isSafeWebsite(lead.website)
    );
}

function isSafeWebsite(website) {
    if (website === "") return true;

    try {
        const { protocol } = new URL(website);
        return protocol === "http:" || protocol === "https:";
    } catch {
        return false;
    }
}

const normalizeWhatsapp = (value) => value.replace(/\D/g, "");

const normalizeInstagram = (value) => {
    const handle = value
        .replace(/^https?:\/\/(www\.)?instagram\.com\//i, "")
        .replace(/^@/, "")
        .replace(/\/+$/, "");

    return handle ? `@${handle}` : "";
};

const normalizeWebsite = (value) => {
    if (!value) return "";
    return /^[a-z][a-z\d+\-.]*:/i.test(value) ? value : `https://${value}`;
};

/** Normaliza os dados de entrada do formulário: trim + formatos padronizados. */
function normalizeLead(rawData) {
    const data = isPlainObject(rawData) ? rawData : {};
    const trimmed = Object.fromEntries(
        LEAD_TEXT_FIELDS.map((field) => [field, toTrimmedString(data[field])])
    );

    return {
        ...trimmed,
        whatsapp: normalizeWhatsapp(trimmed.whatsapp),
        instagram: normalizeInstagram(trimmed.instagram),
        website: normalizeWebsite(trimmed.website)
    };
}

function validateRequiredFields(lead) {
    return Object.entries(REQUIRED_FIELDS).reduce((errors, [field, message]) => {
        if (!isNonEmptyString(lead[field])) {
            errors[field] = message;
        }
        return errors;
    }, {});
}

function validateFieldLengths(lead) {
    return Object.entries(FIELD_LIMITS).reduce((errors, [field, limit]) => {
        if (lead[field].length > limit) {
            errors[field] = `Use no máximo ${limit} caracteres.`;
        }
        return errors;
    }, {});
}

function validateFieldFormats(lead) {
    const errors = {};
    const { whatsapp, instagram, website, source } = lead;
    const { whatsappMinDigits, whatsappMaxDigits } = APP_CONFIG;

    if (source && !isValidSource(source)) {
        errors.source = "Origem não permitida. Selecione uma das opções.";
    }

    if (whatsapp && (whatsapp.length < whatsappMinDigits || whatsapp.length > whatsappMaxDigits)) {
        errors.whatsapp = `Informe um número com DDD (${whatsappMinDigits} a ${whatsappMaxDigits} dígitos).`;
    }

    if (instagram && !INSTAGRAM_PATTERN.test(instagram.slice(1))) {
        errors.instagram = "Use apenas letras, números, ponto ou sublinhado (até 30 caracteres).";
    }

    if (website && !isSafeWebsite(website)) {
        errors.website = "Informe um endereço válido, por exemplo: https://empresa.com.br";
    }

    return errors;
}

/** Valida um lead já normalizado. Retorna { isValid, errors }. */
function validateLead(lead) {
    const errors = {
        ...validateFieldFormats(lead),
        ...validateFieldLengths(lead),
        ...validateRequiredFields(lead)
    };

    return { isValid: Object.keys(errors).length === 0, errors };
}

/* =================================
   6. BUSINESS LOGIC
================================= */
/* Funções puras: recebem a lista atual e retornam uma nova lista.
   Não acessam o DOM nem o LocalStorage. */

const nowIso = () => new Date().toISOString();

function generateLeadId(leads) {
    const existingIds = new Set(leads.map(({ id }) => id));
    let id;

    do {
        id = `lead_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    } while (existingIds.has(id));

    return id;
}

const findLeadById = (leads, id) => leads.find((lead) => lead.id === id) ?? null;

function getExistingLead(leads, id) {
    const lead = findLeadById(leads, id);
    if (!lead) throw new LeadNotFoundError(id);
    return lead;
}

function prepareLeadData(rawData) {
    const data = normalizeLead(rawData);
    const { isValid, errors } = validateLead(data);

    if (!isValid) throw new ValidationError(errors);

    return data;
}

function createLead(leads, rawData) {
    const data = prepareLeadData(rawData);
    const timestamp = nowIso();

    const lead = {
        id: generateLeadId(leads),
        ...data,
        status: INITIAL_STATUS,
        createdAt: timestamp,
        updatedAt: timestamp
    };

    return { lead, leads: [...leads, lead] };
}

function updateLead(leads, id, rawData) {
    const current = getExistingLead(leads, id);
    const data = prepareLeadData(rawData);

    const lead = {
        ...current,
        ...data,
        id: current.id,
        status: current.status,
        createdAt: current.createdAt,
        updatedAt: nowIso()
    };

    return { lead, leads: leads.map((item) => (item.id === id ? lead : item)) };
}

function deleteLead(leads, id) {
    const lead = getExistingLead(leads, id);
    return { lead, leads: leads.filter((item) => item.id !== id) };
}

function updateLeadStatus(leads, id, status) {
    if (!isValidStatus(status)) {
        throw new ValidationError({ status: "Status não permitido." });
    }

    const current = getExistingLead(leads, id);
    const lead = { ...current, status, updatedAt: nowIso() };

    return { lead, leads: leads.map((item) => (item.id === id ? lead : item)) };
}

const normalizeSearchText = (value) =>
    value
        .normalize("NFD")
        .replace(/[̀-ͯ]/g, "")
        .toLowerCase()
        .trim();

/** Pesquisa + status combinados com AND. Não altera a lista original. */
function filterLeads(leads, { searchTerm = "", status = STATUS_FILTER_ALL } = {}) {
    const term = normalizeSearchText(searchTerm);

    return leads.filter(({ company, niche, contactName, status: leadStatus }) => {
        const matchesStatus = status === STATUS_FILTER_ALL || leadStatus === status;
        const matchesSearch =
            !term || [company, niche, contactName].some((field) => normalizeSearchText(field).includes(term));

        return matchesStatus && matchesSearch;
    });
}

const sortLeadsByNewest = (leads) =>
    [...leads].sort((a, b) => b.createdAt.localeCompare(a.createdAt));

function getDashboardStats(leads) {
    const countByStatus = (status) => leads.filter((lead) => lead.status === status).length;

    return {
        total: leads.length,
        inProgress: leads.filter(({ status }) => !FINISHED_STATUSES.includes(status)).length,
        closed: countByStatus(LEAD_STATUS.CLOSED),
        lost: countByStatus(LEAD_STATUS.LOST)
    };
}

const getStatusStep = (status) =>
    STATUS_OPTIONS.findIndex(({ value }) => value === status) + 1;

/* =================================
   7. EXPORT
================================= */
/* Os conversores são funções puras (leads → texto).
   Apenas downloadFile usa APIs do navegador. */

const NOT_INFORMED = "Não informado";
const TXT_DIVIDER = "=".repeat(36);

const formatDate = (isoDate) => dateFormatter.format(new Date(isoDate));

function convertToJSON(leads) {
    return JSON.stringify(leads, null, 2);
}

const isInstagramHandle = (value) =>
    value.startsWith("@") && INSTAGRAM_PATTERN.test(value.slice(1));

/** Evita CSV Injection: texto que parece fórmula ganha um apóstrofo no início. */
function neutralizeFormula(value) {
    if (!CSV_FORMULA_PATTERN.test(value) || isInstagramHandle(value)) return value;
    return `'${value}`;
}

/** Envolve o valor em aspas e duplica as aspas internas (vírgulas e quebras de linha ficam seguras). */
function escapeCSV(value) {
    const text = neutralizeFormula(String(value ?? ""));
    return `"${text.replaceAll('"', '""')}"`;
}

function convertToCSV(leads) {
    const rows = leads.map((lead) =>
        CSV_HEADERS.map((header) => escapeCSV(lead[header])).join(",")
    );

    return [CSV_HEADERS.join(","), ...rows].join("\r\n");
}

function formatLeadAsTXT(lead) {
    return [
        `EMPRESA: ${lead.company}`,
        `NICHO: ${lead.niche}`,
        `CONTATO: ${lead.contactName || NOT_INFORMED}`,
        `WHATSAPP: ${lead.whatsapp || NOT_INFORMED}`,
        `INSTAGRAM: ${lead.instagram || NOT_INFORMED}`,
        `WEBSITE: ${lead.website || NOT_INFORMED}`,
        `ORIGEM: ${SOURCE_LABEL_BY_VALUE.get(lead.source) ?? lead.source}`,
        `STATUS: ${STATUS_LABEL_BY_VALUE.get(lead.status) ?? lead.status}`,
        "",
        "OBSERVAÇÕES:",
        lead.notes || "Sem observações",
        "",
        `DATA DE CRIAÇÃO: ${formatDate(lead.createdAt)}`,
        `ÚLTIMA ATUALIZAÇÃO: ${formatDate(lead.updatedAt)}`,
        TXT_DIVIDER
    ].join("\n");
}

function convertToTXT(leads) {
    const header = [TXT_DIVIDER, "LEAD MANAGER", "EXPORTAÇÃO DE LEADS", TXT_DIVIDER].join("\n");
    return `${[header, ...leads.map(formatLeadAsTXT)].join("\n\n")}\n`;
}

/* O BOM UTF-8 só existe no CSV: ajuda o Excel a reconhecer os acentos. */
const EXPORT_CONVERTERS = Object.freeze({
    txt: convertToTXT,
    csv: (leads) => `${CSV_BOM}${convertToCSV(leads)}`,
    json: convertToJSON
});

/** Nome padrão: lead-manager-AAAA-MM-DD.ext (data local do momento da exportação). */
function buildExportFilename(extension, date = new Date()) {
    const pad = (number) => String(number).padStart(2, "0");
    const day = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

    return `${EXPORT_FILE_PREFIX}-${day}.${extension}`;
}

function downloadFile(content, filename, mimeType) {
    const url = URL.createObjectURL(new Blob([content], { type: mimeType }));
    const link = createElement("a", { attributes: { href: url, download: filename } });

    document.body.append(link);
    link.click();
    link.remove();

    // Libera a URL temporária só depois que o navegador iniciou o download.
    setTimeout(() => URL.revokeObjectURL(url), APP_CONFIG.downloadCleanupDelay);
}

/** Exporta TODOS os leads recebidos (nunca apenas os visíveis na tela). */
function exportLeads(leads, format) {
    if (leads.length === 0) {
        throw new ExportError("Não há leads para exportar.");
    }

    if (!Object.hasOwn(EXPORT_FORMATS, format)) {
        throw new ExportError("Formato de exportação inválido.");
    }

    const { extension, mime } = EXPORT_FORMATS[format];

    try {
        const content = EXPORT_CONVERTERS[format](leads);
        downloadFile(content, buildExportFilename(extension), mime);
    } catch {
        throw new ExportError("Não foi possível gerar o arquivo de exportação.");
    }
}

/* =================================
   8. RENDERING
================================= */

function createElement(tagName, { className, text, attributes = {} } = {}) {
    const element = document.createElement(tagName);
    if (className) element.className = className;
    if (text !== undefined) element.textContent = text;
    Object.entries(attributes).forEach(([name, value]) => element.setAttribute(name, value));
    return element;
}

function createIcon(pathData) {
    const svgNs = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(svgNs, "svg");
    const path = document.createElementNS(svgNs, "path");

    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("aria-hidden", "true");
    svg.setAttribute("focusable", "false");
    path.setAttribute("d", pathData);
    path.setAttribute("fill", "none");
    path.setAttribute("stroke", "currentColor");
    path.setAttribute("stroke-width", "2");
    path.setAttribute("stroke-linecap", "round");
    path.setAttribute("stroke-linejoin", "round");
    svg.append(path);

    return svg;
}

function createOption({ value, label }, selectedValue) {
    const option = createElement("option", { text: label, attributes: { value } });
    option.selected = value === selectedValue;
    return option;
}

function createDetail(label, value, href) {
    const item = createElement("span", { className: "lead-card__detail" });
    item.append(createElement("span", { className: "lead-card__detail-label", text: `${label}:` }));

    if (href) {
        const link = createElement("a", {
            text: value,
            attributes: { href, target: "_blank", rel: "noopener noreferrer" }
        });
        item.append(link);
    } else {
        item.append(document.createTextNode(value));
    }

    return item;
}

function createLeadDetails(lead) {
    const { contactName, whatsapp, instagram, website, source, createdAt } = lead;
    const details = createElement("div", { className: "lead-card__details" });

    if (contactName) details.append(createDetail("Contato", contactName));
    if (whatsapp) details.append(createDetail("WhatsApp", whatsapp, `https://wa.me/${whatsapp}`));
    if (instagram) {
        details.append(createDetail("Instagram", instagram, `https://instagram.com/${instagram.slice(1)}`));
    }
    if (website && isSafeWebsite(website)) {
        details.append(createDetail("Site", new URL(website).hostname, website));
    }

    details.append(createDetail("Origem", SOURCE_LABEL_BY_VALUE.get(source) ?? source));
    details.append(createDetail("Criado em", dateFormatter.format(new Date(createdAt))));

    return details;
}

function createStatusControl(lead) {
    const selectId = `status-${lead.id}`;
    const step = getStatusStep(lead.status);
    const wrapper = createElement("div", { className: "status-control" });

    const label = createElement("label", {
        className: "visually-hidden",
        text: `Status de ${lead.company}`,
        attributes: { for: selectId }
    });

    const select = createElement("select", {
        className: "status-select",
        attributes: { id: selectId, "data-action": "status" }
    });
    select.append(...STATUS_OPTIONS.map((option) => createOption(option, lead.status)));

    const stepText = createElement("span", {
        className: "status-control__step",
        text: `${step}/${STATUS_OPTIONS.length}`,
        attributes: { "aria-hidden": "true", title: `Etapa ${step} de ${STATUS_OPTIONS.length} do funil` }
    });

    wrapper.append(label, stepText, select);
    return wrapper;
}

function createActionButton(action, lead) {
    const isDelete = action === "delete";
    const button = createElement("button", {
        className: `icon-button${isDelete ? " icon-button--danger" : ""}`,
        attributes: {
            type: "button",
            "data-action": action,
            "aria-label": `${isDelete ? "Excluir" : "Editar"} ${lead.company}`,
            title: isDelete ? "Excluir" : "Editar"
        }
    });
    button.append(createIcon(ICON_PATHS[action]));
    return button;
}

function createLeadCard(lead) {
    const card = createElement("li", {
        className: "lead-card",
        attributes: { "data-id": lead.id, "data-status": lead.status }
    });

    const main = createElement("div", { className: "lead-card__main" });
    const heading = createElement("div", { className: "lead-card__heading" });
    heading.append(
        createElement("h3", { className: "lead-card__company", text: lead.company }),
        createElement("span", { className: "lead-card__niche", text: lead.niche })
    );
    main.append(heading, createLeadDetails(lead));

    const controls = createElement("div", { className: "lead-card__controls" });
    const buttons = createElement("div", { className: "lead-card__buttons" });
    buttons.append(createActionButton("edit", lead), createActionButton("delete", lead));
    controls.append(createStatusControl(lead), buttons);

    card.append(main, controls);

    if (lead.notes) {
        card.append(createElement("p", { className: "lead-card__notes", text: lead.notes }));
    }

    return card;
}

function renderDashboard() {
    const { total, inProgress, closed, lost } = getDashboardStats(state.leads);

    elements.statTotal.textContent = total;
    elements.statInProgress.textContent = inProgress;
    elements.statClosed.textContent = closed;
    elements.statLost.textContent = lost;
}

function getNoResultsMessage() {
    const term = state.searchTerm.trim();
    const statusLabel = STATUS_LABEL_BY_VALUE.get(state.statusFilter);

    if (term && statusLabel) {
        return `Nenhum lead com o status “${statusLabel}” corresponde a “${term}”.`;
    }

    if (statusLabel) {
        return "Não encontramos leads com esse status.";
    }

    return `Nenhum lead corresponde a “${term}”. Tente outro termo.`;
}

function renderEmptyState(visibleCount) {
    const hasLeads = state.leads.length > 0;

    elements.emptyState.hidden = hasLeads;
    elements.noResultsState.hidden = !(hasLeads && visibleCount === 0);
    elements.noResultsText.textContent = getNoResultsMessage();
}

function renderLeadCount(visibleCount) {
    const total = state.leads.length;
    const noun = (count) => (count === 1 ? "lead" : "leads");

    if (total === 0) {
        elements.leadCount.textContent = "";
    } else if (visibleCount === total) {
        elements.leadCount.textContent = `${total} ${noun(total)}`;
    } else {
        elements.leadCount.textContent = `${visibleCount} de ${total} ${noun(total)}`;
    }
}

function renderLeads() {
    const visibleLeads = sortLeadsByNewest(
        filterLeads(state.leads, { searchTerm: state.searchTerm, status: state.statusFilter })
    );
    const fragment = document.createDocumentFragment();

    visibleLeads.forEach((lead) => fragment.append(createLeadCard(lead)));
    elements.leadList.replaceChildren(fragment);

    renderLeadCount(visibleLeads.length);
    renderEmptyState(visibleLeads.length);
}

function renderApp() {
    renderDashboard();
    renderLeads();
    elements.addLeadButton.disabled = state.isStorageLocked;
    elements.emptyAddButton.disabled = state.isStorageLocked;
}

function populateSelect(select, options) {
    select.append(...options.map((option) => createOption(option)));
}

function showAlert(message, { canReset = false } = {}) {
    elements.alertMessage.textContent = message;
    elements.resetStorageButton.hidden = !canReset;
    elements.alert.hidden = false;
}

function hideAlert() {
    elements.alert.hidden = true;
}

function showToast(message, type = "success") {
    const { toast } = elements;

    clearTimeout(state.toastTimeoutId);
    toast.textContent = message;
    toast.classList.toggle("toast--error", type === "error");
    toast.hidden = false;

    state.toastTimeoutId = setTimeout(() => {
        toast.hidden = true;
    }, APP_CONFIG.toastDuration);
}

/** Foca um controle do card. Retorna false se o card não está na lista (ex.: saiu do filtro). */
function focusLeadControl(leadId, selector) {
    const card = elements.leadList.querySelector(`[data-id="${CSS.escape(leadId)}"]`);
    const control = card?.querySelector(selector) ?? null;

    control?.focus();
    return control !== null;
}

/* =================================
   9. FORM HANDLING
================================= */

const getFormField = (name) => elements.leadForm.elements.namedItem(name);

function getFormData() {
    const formData = new FormData(elements.leadForm);
    return Object.fromEntries(LEAD_TEXT_FIELDS.map((field) => [field, formData.get(field) ?? ""]));
}

function fillForm(lead) {
    LEAD_TEXT_FIELDS.forEach((field) => {
        const input = getFormField(field);
        if (input) input.value = lead?.[field] ?? "";
    });
}

function clearFormErrors() {
    elements.formErrors.hidden = true;
    elements.formErrors.textContent = "";

    elements.leadForm.querySelectorAll("[aria-invalid='true']").forEach((input) => {
        input.removeAttribute("aria-invalid");
    });

    elements.leadForm.querySelectorAll(".field-error").forEach((message) => {
        message.hidden = true;
        message.textContent = "";
    });
}

function showFormErrors(errors) {
    clearFormErrors();

    const invalidFields = Object.keys(errors);

    invalidFields.forEach((field) => {
        const input = getFormField(field);
        const message = elements.leadForm.querySelector(`#error-${CSS.escape(toKebabCase(field))}`);

        input?.setAttribute("aria-invalid", "true");
        if (message) {
            message.textContent = errors[field];
            message.hidden = false;
        }
    });

    const count = invalidFields.length;
    elements.formErrors.textContent =
        count === 1 ? "Corrija o campo destacado para continuar." : `Corrija os ${count} campos destacados para continuar.`;
    elements.formErrors.hidden = false;

    const firstInvalid = LEAD_TEXT_FIELDS.find((field) => invalidFields.includes(field));
    getFormField(firstInvalid)?.focus();
}

const toKebabCase = (value) => value.replace(/[A-Z]/g, (char) => `-${char.toLowerCase()}`);

function openLeadDialog(lead = null) {
    if (state.isStorageLocked) return;

    state.editingLeadId = lead?.id ?? null;
    elements.leadForm.reset();
    clearFormErrors();
    fillForm(lead);

    elements.leadDialogTitle.textContent = lead ? "Editar lead" : "Novo lead";
    elements.leadDialog.showModal();
    getFormField("company").focus();
}

function closeLeadDialog() {
    if (elements.leadDialog.open) {
        elements.leadDialog.close();
    }
}

/** Executado sempre que o diálogo fecha (botão, Esc ou após salvar): descarta o rascunho. */
function resetLeadDialog() {
    state.editingLeadId = null;
    elements.leadForm.reset();
    clearFormErrors();
}

/** Abre a caixa de confirmação e resolve com true/false. */
function confirmAction({ title, message, confirmLabel }) {
    const { confirmDialog, confirmTitle, confirmMessage, confirmButton } = elements;

    confirmTitle.textContent = title;
    confirmMessage.textContent = message;
    confirmButton.textContent = confirmLabel;
    confirmDialog.returnValue = "";

    return new Promise((resolve) => {
        confirmDialog.addEventListener(
            "close",
            () => resolve(confirmDialog.returnValue === "confirm"),
            { once: true }
        );
        confirmDialog.showModal();
    });
}

/* =================================
   10. EVENT HANDLERS
================================= */

/** Persiste primeiro; só atualiza o estado e a interface se a gravação funcionar. */
function commitLeads(leads) {
    if (state.isStorageLocked) {
        throw new StorageError("Os dados salvos estão corrompidos. Resolva o alerta acima antes de fazer alterações.");
    }

    saveLeads(leads);
    state.leads = leads;
    renderApp();
}

function handleOperationError(error) {
    if (error instanceof LeadNotFoundError) {
        syncFromStorage();
        showToast(error.message, "error");
        return;
    }

    if (error instanceof ValidationError || error instanceof StorageError || error instanceof ExportError) {
        const message = error instanceof ValidationError
            ? Object.values(error.errors).join(" ")
            : error.message;
        showToast(message, "error");
        return;
    }

    showToast("Ocorreu um erro inesperado. Tente novamente.", "error");
}

function handleFormSubmit(event) {
    event.preventDefault();

    const isEditing = state.editingLeadId !== null;
    const formData = getFormData();

    try {
        const { leads } = isEditing
            ? updateLead(state.leads, state.editingLeadId, formData)
            : createLead(state.leads, formData);

        commitLeads(leads);
        closeLeadDialog();
        showToast(isEditing ? "Lead atualizado com sucesso." : "Lead cadastrado com sucesso.");
    } catch (error) {
        if (error instanceof ValidationError) {
            showFormErrors(error.errors);
            return;
        }

        if (error instanceof LeadNotFoundError) {
            closeLeadDialog();
        }

        handleOperationError(error);
    }
}

async function handleDelete(leadId) {
    const lead = findLeadById(state.leads, leadId);

    if (!lead) {
        handleOperationError(new LeadNotFoundError(leadId));
        return;
    }

    const confirmed = await confirmAction({
        title: "Excluir lead?",
        message: `“${lead.company}” será removido permanentemente. Esta ação não pode ser desfeita.`,
        confirmLabel: "Excluir"
    });

    if (!confirmed) return;

    try {
        const { leads } = deleteLead(state.leads, leadId);
        commitLeads(leads);
        showToast("Lead excluído.");
        elements.searchInput.focus();
    } catch (error) {
        handleOperationError(error);
    }
}

function handleStatusChange(leadId, status) {
    try {
        const { lead, leads } = updateLeadStatus(state.leads, leadId, status);
        commitLeads(leads);
        // Com um filtro ativo o lead pode sair da lista: nesse caso o foco volta ao filtro.
        if (!focusLeadControl(leadId, ".status-select")) elements.statusFilter.focus();
        showToast(`Status alterado para “${STATUS_LABEL_BY_VALUE.get(lead.status)}”.`);
    } catch (error) {
        renderLeads(); // restaura o valor anterior no select
        handleOperationError(error);
    }
}

function handleEdit(leadId) {
    const lead = findLeadById(state.leads, leadId);

    if (!lead) {
        handleOperationError(new LeadNotFoundError(leadId));
        return;
    }

    openLeadDialog(lead);
}

function handleLeadListClick(event) {
    const button = event.target.closest("button[data-action]");
    const leadId = button?.closest("[data-id]")?.dataset.id;
    if (!leadId) return;

    if (button.dataset.action === "edit") handleEdit(leadId);
    if (button.dataset.action === "delete") handleDelete(leadId);
}

function handleLeadListChange(event) {
    const select = event.target.closest("select[data-action='status']");
    const leadId = select?.closest("[data-id]")?.dataset.id;
    if (!leadId) return;

    handleStatusChange(leadId, select.value);
}

function handleSearchInput(event) {
    state.searchTerm = event.target.value;
    renderLeads();
}

function handleStatusFilterChange(event) {
    const { value } = event.target;

    if (!isValidStatusFilter(value)) {
        event.target.value = state.statusFilter;
        return;
    }

    state.statusFilter = value;
    renderLeads();
}

function handleClearFilters() {
    state.searchTerm = "";
    state.statusFilter = STATUS_FILTER_ALL;
    elements.searchInput.value = "";
    elements.statusFilter.value = STATUS_FILTER_ALL;
    renderLeads();
    elements.searchInput.focus();
}

function setExportMenuOpen(isOpen) {
    elements.exportMenu.hidden = !isOpen;
    elements.exportButton.setAttribute("aria-expanded", String(isOpen));
}

function handleExportButtonClick() {
    setExportMenuOpen(elements.exportMenu.hidden);
}

function handleExportMenuClick(event) {
    const button = event.target.closest("[data-export-format]");
    if (!button) return;

    setExportMenuOpen(false);
    elements.exportButton.focus();

    try {
        exportLeads(state.leads, button.dataset.exportFormat);
        showToast("Download iniciado.");
    } catch (error) {
        handleOperationError(error);
    }
}

/** Fecha o menu de exportação ao clicar fora dele. */
function handleDocumentClick(event) {
    if (!elements.exportMenu.hidden && !event.target.closest(".export-container")) {
        setExportMenuOpen(false);
    }
}

function handleDocumentKeydown(event) {
    if (event.key === "Escape" && !elements.exportMenu.hidden) {
        setExportMenuOpen(false);
        elements.exportButton.focus();
    }
}

function handleDialogClick(event) {
    if (event.target.closest("[data-action='cancel']")) {
        closeLeadDialog();
    }
}

async function handleResetStorage() {
    const confirmed = await confirmAction({
        title: "Apagar dados corrompidos?",
        message: "Os dados salvos não puderam ser lidos. Apagá-los permite voltar a usar o sistema, mas eles não poderão ser recuperados.",
        confirmLabel: "Apagar dados"
    });

    if (!confirmed) return;

    if (!clearStoredLeads()) {
        showToast("Não foi possível apagar os dados do navegador.", "error");
        return;
    }

    state.isStorageLocked = false;
    state.leads = [];
    hideAlert();
    renderApp();
    showToast("Dados apagados. Você já pode cadastrar novos leads.");
}

function handleStorageEvent(event) {
    // Mantém abas diferentes sincronizadas.
    if (event.key === STORAGE_KEY || event.key === null) {
        syncFromStorage();
    }
}

function bindEvents() {
    elements.addLeadButton.addEventListener("click", () => openLeadDialog());
    elements.emptyAddButton.addEventListener("click", () => openLeadDialog());
    elements.searchInput.addEventListener("input", handleSearchInput);
    elements.statusFilter.addEventListener("change", handleStatusFilterChange);
    elements.clearFiltersButton.addEventListener("click", handleClearFilters);

    elements.exportButton.addEventListener("click", handleExportButtonClick);
    elements.exportMenu.addEventListener("click", handleExportMenuClick);
    document.addEventListener("click", handleDocumentClick);
    document.addEventListener("keydown", handleDocumentKeydown);

    elements.leadList.addEventListener("click", handleLeadListClick);
    elements.leadList.addEventListener("change", handleLeadListChange);

    elements.leadForm.addEventListener("submit", handleFormSubmit);
    elements.leadDialog.addEventListener("click", handleDialogClick);
    elements.leadDialog.addEventListener("close", resetLeadDialog);

    elements.resetStorageButton.addEventListener("click", handleResetStorage);
    elements.dismissAlertButton.addEventListener("click", hideAlert);

    window.addEventListener("storage", handleStorageEvent);
}

/* =================================
   11. INITIALIZATION
================================= */

function syncFromStorage() {
    const { ok, leads, error, canReset } = loadLeads();

    state.leads = leads;
    state.isStorageLocked = !ok && canReset;

    if (ok) {
        hideAlert();
    } else {
        showAlert(error, { canReset });
    }

    renderApp();
}

function initializeApp() {
    populateSelect(elements.sourceSelect, SOURCE_OPTIONS);
    // Alguns navegadores restauram o valor do select ao recarregar; o estado manda.
    elements.statusFilter.value = state.statusFilter;
    bindEvents();
    syncFromStorage();
}

initializeApp();
