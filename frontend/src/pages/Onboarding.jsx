/**
 * First-Time Onboarding Wizard
 *
 * Multi-step wizard for new FilaOps installations:
 * 1. Admin account creation (+ currency / locale)
 * 2. Load example data
 * 3. CSV import for products
 * 4. CSV import for customers
 * 5. CSV import for orders
 * 6. CSV import for inventory (optional)
 * 7. Connect your first printer (optional)
 * 8. Complete - redirect to dashboard
 */
import { useState, useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { API_URL } from "../config/api";
import { errorMessageFromResponse, messageForCaughtError } from "../lib/responseError";
import { useI18n } from "../hooks/useI18n";

// API field names on the account step -> labels resolved via t() inside the component.

const STEPS = {
  ACCOUNT: 1,
  EXAMPLE_DATA: 2,
  PRODUCTS: 3,
  CUSTOMERS: 4,
  ORDERS: 5,
  INVENTORY: 6,
  PRINTER: 7,
  COMPLETE: 8,
};

// Community-tier brands (no PRO required).  Must stay in sync with
// _CORE_BRAND_CODES in backend/app/api/v1/endpoints/device/printers.py.
const COMMUNITY_BRANDS = [
  { value: "generic", labelKey: "onboarding.printer.brandGeneric" },
  { value: "bambulab", label: "Bambu Lab" },
];

// Common currency options surfaced in the onboarding wizard.
// Full list is available in Admin → Settings after first login.
const COMMON_CURRENCIES = [
  "USD", "CAD", "EUR", "GBP", "AUD", "NZD", "JPY", "MXN", "BRL", "INR",
];

// Common BCP-47 locale options.
const COMMON_LOCALES = [
  "en-US", "en-CA", "en-GB", "en-AU", "en-NZ",
  "fr-CA", "fr-FR", "de-DE", "es-MX", "es-ES", "pt-BR", "ja-JP",
];

export default function Onboarding() {
  const navigate = useNavigate();
  const { t } = useI18n();
  const accountFieldLabels = {
    email: t("onboarding.field.email"),
    password: t("onboarding.field.password"),
    full_name: t("onboarding.field.name"),
    company_name: t("onboarding.field.companyName"),
    company_email: t("onboarding.field.companyEmail"),
  };
  const [currentStep, setCurrentStep] = useState(STEPS.ACCOUNT);
  const advanceTimeoutRef = useRef(null);
  const [loading, setLoading] = useState(true);
  const [needsSetup, setNeedsSetup] = useState(false);
  const [error, setError] = useState(null);

  // Step 1: Admin account + currency/locale
  const [accountData, setAccountData] = useState({
    email: "",
    password: "",
    confirmPassword: "",
    full_name: "",
    company_name: "",
    company_email: "",
    currency_code: "USD",
    locale: "en-US",
  });
  const [submittingAccount, setSubmittingAccount] = useState(false);

  // Step 2: Example data
  const [seedExampleData, setSeedExampleData] = useState(true);
  const [seedingData, setSeedingData] = useState(false);
  const [seedResult, setSeedResult] = useState(null);

  // Step 3: Products CSV
  const [productsFile, setProductsFile] = useState(null);
  const [productsResult, setProductsResult] = useState(null);
  const [importingProducts, setImportingProducts] = useState(false);

  // Step 4: Customers CSV
  const [customersFile, setCustomersFile] = useState(null);
  const [customersResult, setCustomersResult] = useState(null);
  const [importingCustomers, setImportingCustomers] = useState(false);

  // Step 5: Orders CSV (optional)
  const [ordersFile, setOrdersFile] = useState(null);
  const [ordersResult, setOrdersResult] = useState(null);
  const [importingOrders, setImportingOrders] = useState(false);
  const [ordersSource, setOrdersSource] = useState("manual");

  // Step 6: Inventory CSV (optional)
  const [inventoryFile, setInventoryFile] = useState(null);
  const [inventoryResult, setInventoryResult] = useState(null);
  const [importingInventory, setImportingInventory] = useState(false);

  // Step 7: Printer (optional)
  const [printerData, setPrinterData] = useState({
    name: "",
    brand: "generic",
    model: "",
  });
  const [printerResult, setPrinterResult] = useState(null);
  const [savingPrinter, setSavingPrinter] = useState(false);

  // Auth token from step 1 — used as Authorization header for subsequent steps
  // (cookies alone are unreliable through nginx proxies in Docker)
  const [setupToken, setSetupToken] = useState(null);

  useEffect(() => {
    checkSetupStatus();
    return () => {
      if (advanceTimeoutRef.current) {
        clearTimeout(advanceTimeoutRef.current);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const scheduleAdvance = (nextStep) => {
    if (advanceTimeoutRef.current) {
      clearTimeout(advanceTimeoutRef.current);
    }
    advanceTimeoutRef.current = setTimeout(() => {
      setCurrentStep(nextStep);
    }, 2000);
  };

  const checkSetupStatus = async () => {
    try {
      const res = await fetch(`${API_URL}/api/v1/setup/status`);
      const data = await res.json();

      if (data.needs_setup) {
        setNeedsSetup(true);
      } else {
        navigate("/admin/login");
      }
    } catch {
      setError(t("onboarding.connectError"));
    } finally {
      setLoading(false);
    }
  };

  const handleAccountChange = (e) => {
    setAccountData({ ...accountData, [e.target.name]: e.target.value });
    setError(null);
  };

  const validatePassword = (password) => {
    if (password.length < 8) return t("onboarding.validation.passwordMin");
    if (!/[A-Z]/.test(password))
      return t("onboarding.validation.passwordUpper");
    if (!/[a-z]/.test(password))
      return t("onboarding.validation.passwordLower");
    if (!/\d/.test(password))
      return t("onboarding.validation.passwordNumber");
    if (!/[!@#$%^&*(),.?":{}|<>_\-+=[\]\\/`~]/.test(password)) {
      return t("onboarding.validation.passwordSpecial");
    }
    return null;
  };

  const handleCreateAccount = async (e) => {
    e.preventDefault();
    setError(null);

    if (accountData.password !== accountData.confirmPassword) {
      setError(t("onboarding.validation.mismatch"));
      return;
    }

    const passwordError = validatePassword(accountData.password);
    if (passwordError) {
      setError(passwordError);
      return;
    }

    setSubmittingAccount(true);

    try {
      const res = await fetch(`${API_URL}/api/v1/setup/initial-admin`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: accountData.email,
          password: accountData.password,
          full_name: accountData.full_name,
          company_name: accountData.company_name,
          // Blank: the server uses the admin email above.
          company_email: accountData.company_email.trim() || undefined,
        }),
      });

      if (!res.ok) {
        throw new Error(await errorMessageFromResponse(res, t("onboarding.err.setupFailed"), accountFieldLabels));
      }

      const data = await res.json();

      // Save short-lived setup token (5 min) for subsequent wizard steps.
      // The full-duration token is in the httpOnly cookie; this one is just
      // for the wizard to use as an Authorization header through nginx.
      const token = data.setup_token || data.access_token;
      if (token) {
        setSetupToken(token);
      }

      // Fetch and store user data so AdminLayout knows the user is an admin
      try {
        const meRes = await fetch(`${API_URL}/api/v1/auth/me`, {
          credentials: "include",
          headers: token
            ? { Authorization: `Bearer ${token}` }
            : {},
        });
        if (meRes.ok) {
          const userData = await meRes.json();
          localStorage.setItem("adminUser", JSON.stringify(userData));
        }
      } catch {
        // If this fails, user will be treated as non-admin until re-login
      }

      // Persist currency + locale to company settings immediately after
      // account creation while we still have the setup token.
      try {
        await fetch(`${API_URL}/api/v1/settings/company`, {
          method: "PATCH",
          credentials: "include",
          headers: {
            "Content-Type": "application/json",
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify({
            currency_code: accountData.currency_code || "USD",
            locale: accountData.locale || "en-US",
          }),
        });
      } catch {
        // Non-critical — operator can update in Settings later
      }

      // Move to next step (example data)
      setCurrentStep(STEPS.EXAMPLE_DATA);
    } catch (err) {
      setError(messageForCaughtError(err));
    } finally {
      setSubmittingAccount(false);
    }
  };

  const handleSeedExampleData = async () => {
    if (!seedExampleData) {
      // Skip this step
      setCurrentStep(STEPS.PRODUCTS);
      return;
    }

    setSeedingData(true);
    setError(null);

    try {
      const res = await fetch(`${API_URL}/api/v1/setup/seed-example-data`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(setupToken ? { Authorization: `Bearer ${setupToken}` } : {}),
        },
      });

      if (!res.ok) {
        throw new Error(await errorMessageFromResponse(res, t("onboarding.err.seedingFailed")));
      }

      const data = await res.json();

      setSeedResult(data);
      scheduleAdvance(STEPS.PRODUCTS);
    } catch (err) {
      setError(messageForCaughtError(err));
    } finally {
      setSeedingData(false);
    }
  };

  const handleProductsImport = async () => {
    if (!productsFile) {
      // Skip this step - no file selected
      setCurrentStep(STEPS.CUSTOMERS);
      return;
    }

    setImportingProducts(true);
    setError(null);

    try {
      const formData = new FormData();
      formData.append("file", productsFile);

      const res = await fetch(`${API_URL}/api/v1/items/import`, {
        method: "POST",
        headers: setupToken ? { Authorization: `Bearer ${setupToken}` } : {},
        body: formData,
      });

      if (!res.ok) {
        throw new Error(await errorMessageFromResponse(res, t("onboarding.err.importFailed")));
      }

      const data = await res.json();

      setProductsResult(data);
      scheduleAdvance(STEPS.CUSTOMERS);
    } catch (err) {
      setError(messageForCaughtError(err));
    } finally {
      setImportingProducts(false);
    }
  };

  const handleCustomersImport = async () => {
    if (!customersFile) {
      // Skip this step - no file selected
      setCurrentStep(STEPS.ORDERS);
      return;
    }

    setImportingCustomers(true);
    setError(null);

    try {
      const formData = new FormData();
      formData.append("file", customersFile);

      const res = await fetch(`${API_URL}/api/v1/admin/customers/import`, {
        method: "POST",
        headers: setupToken ? { Authorization: `Bearer ${setupToken}` } : {},
        body: formData,
      });

      if (!res.ok) {
        throw new Error(await errorMessageFromResponse(res, t("onboarding.err.importFailed")));
      }

      const data = await res.json();

      setCustomersResult(data);
      scheduleAdvance(STEPS.ORDERS);
    } catch (err) {
      setError(messageForCaughtError(err));
    } finally {
      setImportingCustomers(false);
    }
  };

  const handleOrdersImport = async () => {
    if (!ordersFile) {
      // Skip this step - no file selected
      setCurrentStep(STEPS.INVENTORY);
      return;
    }

    setImportingOrders(true);
    setError(null);

    try {
      const formData = new FormData();
      formData.append("file", ordersFile);

      const params = new URLSearchParams();
      params.set("create_customers", "true");
      params.set("source", ordersSource);

      const url = `${API_URL}/api/v1/admin/orders/import?${params}`;

      const res = await fetch(url, {
        method: "POST",
        headers: setupToken ? { Authorization: `Bearer ${setupToken}` } : {},
        body: formData,
      });

      if (!res.ok) {
        throw new Error(await errorMessageFromResponse(res, t("onboarding.err.importFailed")));
      }

      const data = await res.json();

      setOrdersResult(data);
      scheduleAdvance(STEPS.INVENTORY);
    } catch (err) {
      setError(messageForCaughtError(err));
    } finally {
      setImportingOrders(false);
    }
  };

  const handleInventoryImport = async () => {
    if (!inventoryFile) {
      setCurrentStep(STEPS.PRINTER);
      return;
    }

    setImportingInventory(true);
    setError(null);

    try {
      const formData = new FormData();
      formData.append("file", inventoryFile);

      const res = await fetch(`${API_URL}/api/v1/admin/import/inventory`, {
        method: "POST",
        headers: setupToken ? { Authorization: `Bearer ${setupToken}` } : {},
        body: formData,
      });

      if (!res.ok) {
        throw new Error(await errorMessageFromResponse(res, t("onboarding.err.importFailed")));
      }

      const data = await res.json();

      setInventoryResult(data);
      scheduleAdvance(STEPS.PRINTER);
    } catch (err) {
      setError(messageForCaughtError(err));
    } finally {
      setImportingInventory(false);
    }
  };

  /**
   * Step 7: Create a printer.
   *
   * Minimal payload — name + brand + model (all required by PrinterCreate).
   * The code is auto-generated server-side via GET /device/printers/generate-code
   * before the POST so we always supply a valid unique code.
   *
   * Only Community-tier brands (bambulab, generic) are offered here;
   * Klipper / OctoPrint / Prusa / Creality require PRO and can be added
   * from Admin → Printers after first login.
   */
  const handleAddPrinter = async () => {
    const { name, brand, model } = printerData;

    if (!name.trim() || !model.trim()) {
      setError(t("onboarding.err.printerRequired"));
      return;
    }

    setSavingPrinter(true);
    setError(null);

    try {
      // Auto-generate a printer code
      const prefix = brand === "generic" ? "PRT" : brand.toUpperCase().slice(0, 3);
      const codeRes = await fetch(
        `${API_URL}/api/v1/device/printers/generate-code?prefix=${prefix}`,
        {
          credentials: "include",
          headers: setupToken ? { Authorization: `Bearer ${setupToken}` } : {},
        }
      );
      let printerCode = `${prefix}-001`;
      if (codeRes.ok) {
        const codeData = await codeRes.json();
        printerCode = codeData.code;
      } else {
        // Code gen failed — fall back to a safe default.
        // The backend enforces duplicate-code uniqueness (400), so the POST
        // will surface a clear error to the user if the fallback is taken.
        // eslint-disable-next-line no-console
        console.warn(
          `[Onboarding] /device/printers/generate-code returned ${codeRes.status}; using fallback ${printerCode}`,
        );
      }

      const res = await fetch(`${API_URL}/api/v1/device/printers/`, {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          ...(setupToken ? { Authorization: `Bearer ${setupToken}` } : {}),
        },
        body: JSON.stringify({
          code: printerCode,
          name: name.trim(),
          brand,
          model: model.trim(),
          active: true,
          connection_config: {},
          capabilities: {},
        }),
      });

      if (!res.ok) {
        throw new Error(await errorMessageFromResponse(res, t("onboarding.err.addPrinter")));
      }

      const data = await res.json();

      setPrinterResult(data);
      scheduleAdvance(STEPS.COMPLETE);
    } catch (err) {
      setError(messageForCaughtError(err));
    } finally {
      setSavingPrinter(false);
    }
  };

  const skipPrinterStep = () => {
    setCurrentStep(STEPS.COMPLETE);
  };

  const prevStep = () => {
    if (currentStep > STEPS.ACCOUNT) {
      if (advanceTimeoutRef.current) {
        clearTimeout(advanceTimeoutRef.current);
        advanceTimeoutRef.current = null;
      }
      setCurrentStep(currentStep - 1);
      setError(null);
    }
  };

  const handleComplete = () => {
    window.dispatchEvent(new Event("filaops-locale-refresh"));
    navigate("/admin");
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center" style={{ backgroundColor: 'var(--bg-primary)' }} data-zh-skip>
        <div style={{ color: 'var(--text-primary)' }}>{t("onboarding.checking")}</div>
      </div>
    );
  }

  if (!needsSetup) {
    return null;
  }

  const getStepTitle = () => {
    switch (currentStep) {
      case STEPS.ACCOUNT:
        return t("onboarding.step.account");
      case STEPS.EXAMPLE_DATA:
        return t("onboarding.step.exampleData");
      case STEPS.PRODUCTS:
        return t("onboarding.step.products");
      case STEPS.CUSTOMERS:
        return t("onboarding.step.customers");
      case STEPS.ORDERS:
        return t("onboarding.step.orders");
      case STEPS.INVENTORY:
        return t("onboarding.step.inventory");
      case STEPS.PRINTER:
        return t("onboarding.step.printer");
      case STEPS.COMPLETE:
        return t("onboarding.step.complete");
      default:
        return t("onboarding.step.welcome");
    }
  };

  const getStepNumber = () => {
    return currentStep;
  };

  const getTotalSteps = () => {
    return 8;
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4" style={{ backgroundColor: 'var(--bg-primary)' }} data-zh-skip>
      <div className="max-w-2xl w-full">
        {/* Progress Bar */}
        <div className="mb-8">
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm" style={{ color: 'var(--text-secondary)' }}>
              {t("onboarding.stepOf", { current: getStepNumber(), total: getTotalSteps() })}
            </span>
            <span className="text-sm" style={{ color: 'var(--text-secondary)' }}>
              {Math.round((getStepNumber() / getTotalSteps()) * 100)}%
            </span>
          </div>
          <div className="w-full rounded-full h-2" style={{ backgroundColor: 'var(--bg-secondary)' }}>
            <div
              className="h-2 rounded-full transition-all duration-300"
              style={{ backgroundColor: 'var(--primary)', width: `${(getStepNumber() / getTotalSteps()) * 100}%` }}
            />
          </div>
        </div>

        {/* Header */}
        <div className="text-center mb-8">
          <h1 className="text-3xl font-bold mb-2" style={{ color: 'var(--text-primary)' }}>
            {getStepTitle()}
          </h1>
          <p style={{ color: 'var(--text-secondary)' }}>
            {currentStep === STEPS.ACCOUNT &&
              t("onboarding.desc.account")}
            {currentStep === STEPS.EXAMPLE_DATA &&
              t("onboarding.desc.exampleData")}
            {currentStep === STEPS.PRODUCTS &&
              t("onboarding.desc.products")}
            {currentStep === STEPS.CUSTOMERS &&
              t("onboarding.desc.customers")}
            {currentStep === STEPS.ORDERS &&
              t("onboarding.desc.orders")}
            {currentStep === STEPS.INVENTORY &&
              t("onboarding.desc.inventory")}
            {currentStep === STEPS.PRINTER &&
              t("onboarding.desc.printer")}
            {currentStep === STEPS.COMPLETE &&
              t("onboarding.desc.complete")}
          </p>
        </div>

        {/* Error Display */}
        {error && (
          <div className="bg-red-500/10 border border-red-500/30 rounded-lg p-3 text-red-400 text-sm mb-6">
            {error}
          </div>
        )}

        {/* Step Content */}
        <div className="rounded-xl p-6" style={{ backgroundColor: 'var(--bg-card)', border: '1px solid var(--border-subtle)' }}>
          {/* Step 1: Account Creation + Currency/Locale */}
          {currentStep === STEPS.ACCOUNT && (
            <form onSubmit={handleCreateAccount} className="space-y-4">
              <div>
                <label className="block text-sm font-medium mb-1"
                style={{ color: 'var(--text-secondary)' }}>
                  {t("onboarding.field.name")}
                </label>
                <input
                  type="text"
                  name="full_name"
                  value={accountData.full_name}
                  onChange={handleAccountChange}
                  required
                  className="w-full px-3 py-2 rounded-lg focus:outline-none transition-all"
                  style={{
                    backgroundColor: 'var(--bg-secondary)',
                    border: '1px solid var(--border-subtle)',
                    color: 'var(--text-primary)'
                  }}
                  placeholder={t("onboarding.placeholder.name")}
                />
              </div>

              <div>
                <label className="block text-sm font-medium mb-1"
                style={{ color: 'var(--text-secondary)' }}>
                  {t("onboarding.field.email")}
                </label>
                <input
                  type="email"
                  name="email"
                  value={accountData.email}
                  onChange={handleAccountChange}
                  required
                  className="w-full px-3 py-2 rounded-lg focus:outline-none transition-all"
                  style={{
                    backgroundColor: 'var(--bg-secondary)',
                    border: '1px solid var(--border-subtle)',
                    color: 'var(--text-primary)'
                  }}
                  placeholder={t("onboarding.placeholder.email")}
                />
              </div>

              <div>
                <label className="block text-sm font-medium mb-1"
                style={{ color: 'var(--text-secondary)' }}>
                  {t("onboarding.field.password")}
                </label>
                <input
                  type="password"
                  name="password"
                  value={accountData.password}
                  onChange={handleAccountChange}
                  required
                  minLength={8}
                  className="w-full px-3 py-2 rounded-lg focus:outline-none transition-all"
                  style={{
                    backgroundColor: 'var(--bg-secondary)',
                    border: '1px solid var(--border-subtle)',
                    color: 'var(--text-primary)'
                  }}
                  placeholder="••••••••"
                />
                <ul className="text-xs mt-1 space-y-0.5"
                style={{ color: 'var(--text-secondary)' }}>
                  <li>• {t("onboarding.passwordRule.len")}</li>
                  <li>• {t("onboarding.passwordRule.case")}</li>
                  <li>• {t("onboarding.passwordRule.number")}</li>
                  <li>• {t("onboarding.passwordRule.special")}</li>
                </ul>
              </div>

              <div>
                <label className="block text-sm font-medium mb-1"
                style={{ color: 'var(--text-secondary)' }}>
                  {t("onboarding.field.confirmPassword")}
                </label>
                <input
                  type="password"
                  name="confirmPassword"
                  value={accountData.confirmPassword}
                  onChange={handleAccountChange}
                  required
                  className="w-full px-3 py-2 rounded-lg focus:outline-none transition-all"
                  style={{
                    backgroundColor: 'var(--bg-secondary)',
                    border: '1px solid var(--border-subtle)',
                    color: 'var(--text-primary)'
                  }}
                  placeholder="••••••••"
                />
              </div>

              <div>
                <label className="block text-sm font-medium mb-1"
                style={{ color: 'var(--text-secondary)' }}>
                  {t("onboarding.field.companyName")} <span style={{ color: 'var(--text-secondary)' }}>{t("onboarding.optional")}</span>
                </label>
                <input
                  type="text"
                  name="company_name"
                  value={accountData.company_name}
                  onChange={handleAccountChange}
                  className="w-full px-3 py-2 rounded-lg focus:outline-none transition-all"
                  style={{
                    backgroundColor: 'var(--bg-secondary)',
                    border: '1px solid var(--border-subtle)',
                    color: 'var(--text-primary)'
                  }}
                  placeholder={t("onboarding.placeholder.company")}
                />
              </div>

              <div>
                <label className="block text-sm font-medium mb-1"
                style={{ color: 'var(--text-secondary)' }}>
                  {t("onboarding.field.companyEmail")} <span style={{ color: 'var(--text-secondary)' }}>{t("onboarding.optional")}</span>
                </label>
                <input
                  type="email"
                  name="company_email"
                  value={accountData.company_email}
                  onChange={handleAccountChange}
                  className="w-full px-3 py-2 rounded-lg focus:outline-none transition-all"
                  style={{
                    backgroundColor: 'var(--bg-secondary)',
                    border: '1px solid var(--border-subtle)',
                    color: 'var(--text-primary)'
                  }}
                  placeholder={accountData.email || t("onboarding.placeholder.supportEmail")}
                />
                <p className="text-xs mt-1" style={{ color: 'var(--text-secondary)' }}>
                  {t("onboarding.companyEmailHint")}
                </p>
              </div>

              {/* Currency & Locale — affects invoices and number formatting */}
              <div className="pt-2 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
                <p className="text-xs mb-3" style={{ color: 'var(--text-secondary)' }}>
                  {t("onboarding.currencyLocaleHint")}
                </p>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-sm font-medium mb-1"
                    style={{ color: 'var(--text-secondary)' }}>
                      {t("onboarding.currency")}
                    </label>
                    <select
                      name="currency_code"
                      value={accountData.currency_code}
                      onChange={handleAccountChange}
                      className="w-full px-3 py-2 rounded-lg focus:outline-none transition-all"
                      style={{
                        backgroundColor: 'var(--bg-secondary)',
                        border: '1px solid var(--border-subtle)',
                        color: 'var(--text-primary)'
                      }}
                    >
                      {COMMON_CURRENCIES.map((code) => (
                        <option key={code} value={code}>{t(`onboarding.currency.${code}`)}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-medium mb-1"
                    style={{ color: 'var(--text-secondary)' }}>
                      {t("onboarding.locale")}
                    </label>
                    <select
                      name="locale"
                      value={accountData.locale}
                      onChange={handleAccountChange}
                      className="w-full px-3 py-2 rounded-lg focus:outline-none transition-all"
                      style={{
                        backgroundColor: 'var(--bg-secondary)',
                        border: '1px solid var(--border-subtle)',
                        color: 'var(--text-primary)'
                      }}
                    >
                      {COMMON_LOCALES.map((code) => (
                        <option key={code} value={code}>{t(`onboarding.locale.${code}`)}</option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              <button
                type="submit"
                disabled={submittingAccount}
                className="w-full py-3 rounded-lg font-medium disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                style={{
                  background: 'linear-gradient(90deg, var(--primary), var(--primary-light))',
                  color: 'white'
                }}
              >
                {submittingAccount
                  ? t("onboarding.creatingAccount")
                  : t("onboarding.createAccount")}
              </button>
            </form>
          )}

          {/* Step 2: Example Data */}
          {currentStep === STEPS.EXAMPLE_DATA && (
            <div className="space-y-6">
              <div className="rounded-lg p-4" style={{ backgroundColor: 'rgba(2, 109, 248, 0.1)', border: '1px solid rgba(2, 109, 248, 0.3)' }}>
                <h3 className="font-medium mb-2" style={{ color: 'var(--text-primary)' }}>
                  {t("onboarding.seed.title")}
                </h3>
                <p className="text-sm mb-4" style={{ color: 'var(--text-secondary)' }}>
                  {t("onboarding.seed.intro")}
                </p>
                <ul className="text-sm space-y-2 mb-4" style={{ color: 'var(--text-primary)' }}>
                  <li>
                    • <strong>{t("onboarding.seed.materials")}</strong> {t("onboarding.seed.materialsList")}
                  </li>
                  <li>
                    • <strong>{t("onboarding.seed.colors")}</strong> {t("onboarding.seed.colorsList")}
                  </li>
                  <li>
                    • <strong>{t("onboarding.seed.combos")}</strong> {t("onboarding.seed.combosHint")}
                  </li>
                  <li>• {t("onboarding.seed.exampleItems")}</li>
                </ul>
                <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
                  {t("onboarding.seed.outro")}
                </p>
              </div>

              {!seedExampleData && (
                <div className="bg-yellow-500/10 border border-yellow-500/30 rounded-lg p-4">
                  <h4 className="text-yellow-400 font-medium mb-2">{t("onboarding.seed.skipWarnTitle")}</h4>
                  <p className="text-yellow-200/70 text-sm">
                    {t("onboarding.seed.skipWarnBody")}
                  </p>
                </div>
              )}

              <div className="flex items-center gap-3">
                <input
                  type="checkbox"
                  id="seedData"
                  checked={seedExampleData}
                  onChange={(e) => setSeedExampleData(e.target.checked)}
                  className="w-5 h-5 rounded"
                  style={{
                    borderColor: 'var(--border-subtle)',
                    backgroundColor: 'var(--bg-secondary)',
                    accentColor: 'var(--primary)'
                  }}
                />
                <label
                  htmlFor="seedData"
                  className="cursor-pointer"
                  style={{ color: 'var(--text-primary)' }}
                >
                  {t("onboarding.seed.checkbox")}
                </label>
              </div>

              {seedResult && (
                <div className="bg-green-500/10 border border-green-500/30 rounded-lg p-4">
                  <div className="text-green-400 font-medium mb-2">
                    {t("onboarding.seed.success")}
                  </div>
                  <div className="text-sm space-y-1" style={{ color: 'var(--text-primary)' }}>
                    <div>
                      • {t("onboarding.seed.itemsCreated", { count: seedResult.items_created })}
                    </div>
                    <div>
                      • {t("onboarding.seed.materialsAdded", { count: seedResult.materials_created })}
                    </div>
                    <div>• {t("onboarding.seed.colorsAdded", { count: seedResult.colors_created })}</div>
                    <div>
                      • {t("onboarding.seed.skusCreated", {
                        count: seedResult.material_products_created || seedResult.links_created,
                      })}
                    </div>
                    <div className="text-xs mt-2" style={{ color: 'var(--text-secondary)' }}>
                      {t("onboarding.seed.updateInventory")}
                    </div>
                  </div>
                </div>
              )}

              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={prevStep}
                  disabled={seedingData}
                  className="px-4 py-3 disabled:opacity-50 transition-colors"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  {t("onboarding.back")}
                </button>
                <button
                  onClick={handleSeedExampleData}
                  disabled={seedingData}
                  className="flex-1 py-3 rounded-lg font-medium disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                  style={{
                    background: 'linear-gradient(90deg, var(--primary), var(--primary-light))',
                    color: 'white'
                  }}
                >
                  {seedingData
                    ? t("onboarding.loading")
                    : seedExampleData
                    ? t("onboarding.loadExampleData")
                    : t("onboarding.skipStep")}
                </button>
              </div>
            </div>
          )}

          {/* Step 3: Products Import */}
          {currentStep === STEPS.PRODUCTS && (
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium mb-2"
                style={{ color: 'var(--text-secondary)' }}>
                  {t("onboarding.productsCsv")}
                </label>
                <input
                  type="file"
                  accept=".csv"
                  onChange={(e) => setProductsFile(e.target.files[0])}
                  className="w-full px-3 py-2 rounded-lg text-sm"
                  style={{
                    backgroundColor: 'var(--bg-secondary)',
                    border: '1px solid var(--border-subtle)',
                    color: 'var(--text-primary)'
                  }}
                />
                <p className="text-xs mt-2"
                style={{ color: 'var(--text-secondary)' }}>
                  {t("onboarding.productsCsvHint")}
                </p>
              </div>

              {productsResult && (
                <div className="bg-green-500/10 border border-green-500/30 rounded-lg p-3 text-green-400 text-sm">
                  <div>{t("onboarding.result.created", { count: productsResult.created || 0 })}</div>
                  <div>{t("onboarding.result.updated", { count: productsResult.updated || 0 })}</div>
                  {productsResult.errors?.length > 0 && (
                    <div className="mt-2 text-red-400">
                      {t("onboarding.result.errors", { count: productsResult.errors.length })}
                    </div>
                  )}
                </div>
              )}

              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={prevStep}
                  disabled={importingProducts}
                  className="px-4 py-3 disabled:opacity-50 transition-colors"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  {t("onboarding.back")}
                </button>
                <button
                  onClick={handleProductsImport}
                  disabled={importingProducts}
                  className="flex-1 py-3 rounded-lg font-medium disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                  style={{
                    background: 'linear-gradient(90deg, var(--primary), var(--primary-light))',
                    color: 'white'
                  }}
                >
                  {importingProducts
                    ? t("onboarding.importing")
                    : productsFile
                    ? t("onboarding.importProducts")
                    : t("onboarding.skipStep")}
                </button>
              </div>
            </div>
          )}

          {/* Step 4: Customers Import */}
          {currentStep === STEPS.CUSTOMERS && (
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium mb-2"
                style={{ color: 'var(--text-secondary)' }}>
                  {t("onboarding.customersCsv")}
                </label>
                <input
                  type="file"
                  accept=".csv"
                  onChange={(e) => setCustomersFile(e.target.files[0])}
                  className="w-full px-3 py-2 rounded-lg text-sm"
                  style={{
                    backgroundColor: 'var(--bg-secondary)',
                    border: '1px solid var(--border-subtle)',
                    color: 'var(--text-primary)'
                  }}
                />
                <p className="text-xs mt-2"
                style={{ color: 'var(--text-secondary)' }}>
                  {t("onboarding.customersCsvHint")}
                </p>
              </div>

              {customersResult && (
                <div className="bg-green-500/10 border border-green-500/30 rounded-lg p-3 text-green-400 text-sm">
                  <div>{t("onboarding.result.imported", { count: customersResult.imported || 0 })}</div>
                  <div>{t("onboarding.result.skipped", { count: customersResult.skipped || 0 })}</div>
                </div>
              )}

              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={prevStep}
                  disabled={importingCustomers}
                  className="px-4 py-3 disabled:opacity-50 transition-colors"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  {t("onboarding.back")}
                </button>
                <button
                  onClick={handleCustomersImport}
                  disabled={importingCustomers}
                  className="flex-1 py-3 rounded-lg font-medium disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                  style={{
                    background: 'linear-gradient(90deg, var(--primary), var(--primary-light))',
                    color: 'white'
                  }}
                >
                  {importingCustomers
                    ? t("onboarding.importing")
                    : customersFile
                    ? t("onboarding.importCustomers")
                    : t("onboarding.skipStep")}
                </button>
              </div>
            </div>
          )}

          {/* Step 5: Orders Import */}
          {currentStep === STEPS.ORDERS && (
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium mb-2"
                style={{ color: 'var(--text-secondary)' }}>
                  {t("onboarding.orderSource")}
                </label>
                <select
                  value={ordersSource}
                  onChange={(e) => setOrdersSource(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg focus:outline-none transition-all"
                  style={{
                    backgroundColor: 'var(--bg-secondary)',
                    border: '1px solid var(--border-subtle)',
                    color: 'var(--text-primary)'
                  }}
                >
                  <option value="manual">{t("onboarding.source.manual")}</option>
                  <option value="squarespace">Squarespace</option>
                  <option value="woocommerce">WooCommerce</option>
                  <option value="etsy">Etsy</option>
                  <option value="tiktok">TikTok Shop</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium mb-2"
                style={{ color: 'var(--text-secondary)' }}>
                  {t("onboarding.ordersCsv")}
                </label>
                <input
                  type="file"
                  accept=".csv"
                  onChange={(e) => setOrdersFile(e.target.files?.[0] || null)}
                  className="w-full px-3 py-2 rounded-lg text-sm"
                  style={{
                    backgroundColor: 'var(--bg-secondary)',
                    border: '1px solid var(--border-subtle)',
                    color: 'var(--text-primary)'
                  }}
                />
                <p className="text-xs mt-2"
                style={{ color: 'var(--text-secondary)' }}>
                  {t("onboarding.ordersCsvHint")}
                </p>
              </div>

              {ordersResult && (
                <div className="bg-green-500/10 border border-green-500/30 rounded-lg p-3 text-green-400 text-sm">
                  <div>{t("onboarding.result.created", { count: ordersResult.created || 0 })}</div>
                  {ordersResult.skipped > 0 && (
                    <div>{t("onboarding.result.skipped", { count: ordersResult.skipped || 0 })}</div>
                  )}
                  {ordersResult.errors && ordersResult.errors.length > 0 && (
                    <div className="text-yellow-400 mt-2">
                      {t("onboarding.result.errors", { count: ordersResult.errors.length })}
                    </div>
                  )}
                </div>
              )}

              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={prevStep}
                  disabled={importingOrders}
                  className="px-4 py-3 disabled:opacity-50 transition-colors"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  {t("onboarding.back")}
                </button>
                <button
                  onClick={handleOrdersImport}
                  disabled={importingOrders}
                  className="flex-1 py-3 rounded-lg font-medium disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                  style={{
                    background: 'linear-gradient(90deg, var(--primary), var(--primary-light))',
                    color: 'white'
                  }}
                >
                  {importingOrders
                    ? t("onboarding.importing")
                    : ordersFile
                    ? t("onboarding.importOrders")
                    : t("onboarding.skipStep")}
                </button>
              </div>
            </div>
          )}

          {/* Step 6: Inventory Import (Optional) */}
          {currentStep === STEPS.INVENTORY && (
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium mb-2"
                style={{ color: 'var(--text-secondary)' }}>
                  {t("onboarding.inventoryCsv")}
                </label>
                <input
                  type="file"
                  accept=".csv"
                  onChange={(e) => setInventoryFile(e.target.files[0])}
                  className="w-full px-3 py-2 rounded-lg text-sm"
                  style={{
                    backgroundColor: 'var(--bg-secondary)',
                    border: '1px solid var(--border-subtle)',
                    color: 'var(--text-primary)'
                  }}
                />
                <p className="text-xs mt-2"
                style={{ color: 'var(--text-secondary)' }}>
                  {t("onboarding.inventoryCsvHint")}
                </p>
              </div>

              {inventoryResult && (
                <div className="bg-green-500/10 border border-green-500/30 rounded-lg p-3 text-green-400 text-sm">
                  <div>{t("onboarding.result.created", { count: inventoryResult.created || 0 })}</div>
                  <div>{t("onboarding.result.updated", { count: inventoryResult.updated || 0 })}</div>
                  {inventoryResult.errors && inventoryResult.errors.length > 0 && (
                    <div className="text-yellow-400 mt-2">
                      {t("onboarding.result.errors", { count: inventoryResult.errors.length })}
                    </div>
                  )}
                </div>
              )}

              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={prevStep}
                  disabled={importingInventory}
                  className="px-4 py-3 disabled:opacity-50 transition-colors"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  {t("onboarding.back")}
                </button>
                <button
                  onClick={handleInventoryImport}
                  disabled={importingInventory}
                  className="flex-1 py-3 rounded-lg font-medium disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                  style={{
                    background: 'linear-gradient(90deg, var(--primary), var(--primary-light))',
                    color: 'white'
                  }}
                >
                  {importingInventory
                    ? t("onboarding.importing")
                    : inventoryFile
                    ? t("onboarding.importInventory")
                    : t("onboarding.skipStep")}
                </button>
              </div>
            </div>
          )}

          {/* Step 7: Connect First Printer (Optional) */}
          {currentStep === STEPS.PRINTER && (
            <div className="space-y-4">
              <div className="rounded-lg p-4" style={{ backgroundColor: 'rgba(2, 109, 248, 0.1)', border: '1px solid rgba(2, 109, 248, 0.3)' }}>
                <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
                  {t("onboarding.printer.intro")}
                </p>
              </div>

              {printerResult ? (
                <div className="bg-green-500/10 border border-green-500/30 rounded-lg p-4">
                  <div className="text-green-400 font-medium mb-1">
                    {t("onboarding.printer.added", { name: printerResult.name, code: printerResult.code })}
                  </div>
                  <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
                    {t("onboarding.printer.configHint")}
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  <div>
                    <label className="block text-sm font-medium mb-1"
                    style={{ color: 'var(--text-secondary)' }}>
                      {t("onboarding.printer.name")} <span style={{ color: 'var(--text-secondary)' }}>{t("onboarding.printer.nameHint")}</span>
                    </label>
                    <input
                      type="text"
                      value={printerData.name}
                      onChange={(e) =>
                        setPrinterData({ ...printerData, name: e.target.value })
                      }
                      className="w-full px-3 py-2 rounded-lg focus:outline-none transition-all"
                      style={{
                        backgroundColor: 'var(--bg-secondary)',
                        border: '1px solid var(--border-subtle)',
                        color: 'var(--text-primary)'
                      }}
                      placeholder={t("onboarding.printer.namePlaceholder")}
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-sm font-medium mb-1"
                      style={{ color: 'var(--text-secondary)' }}>
                        {t("onboarding.printer.brand")}
                      </label>
                      <select
                        value={printerData.brand}
                        onChange={(e) =>
                          setPrinterData({ ...printerData, brand: e.target.value, model: "" })
                        }
                        className="w-full px-3 py-2 rounded-lg focus:outline-none transition-all"
                        style={{
                          backgroundColor: 'var(--bg-secondary)',
                          border: '1px solid var(--border-subtle)',
                          color: 'var(--text-primary)'
                        }}
                      >
                        {COMMUNITY_BRANDS.map((b) => (
                          <option key={b.value} value={b.value}>{b.labelKey ? t(b.labelKey) : b.label}</option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-sm font-medium mb-1"
                      style={{ color: 'var(--text-secondary)' }}>
                        {t("onboarding.printer.model")}
                      </label>
                      {printerData.brand === "bambulab" ? (
                        <select
                          value={printerData.model}
                          onChange={(e) =>
                            setPrinterData({ ...printerData, model: e.target.value })
                          }
                          className="w-full px-3 py-2 rounded-lg focus:outline-none transition-all"
                          style={{
                            backgroundColor: 'var(--bg-secondary)',
                            border: '1px solid var(--border-subtle)',
                            color: 'var(--text-primary)'
                          }}
                        >
                          <option value="">{t("onboarding.printer.selectModel")}</option>
                          <option value="H3C">H3C</option>
                          <option value="H2D">H2D</option>
                          <option value="X1C">X1 Carbon</option>
                          <option value="X1E">X1E</option>
                          <option value="P1S">P1S</option>
                          <option value="P1P">P1P</option>
                          <option value="A1">A1</option>
                          <option value="A1 mini">A1 mini</option>
                        </select>
                      ) : (
                        <input
                          type="text"
                          value={printerData.model}
                          onChange={(e) =>
                            setPrinterData({ ...printerData, model: e.target.value })
                          }
                          className="w-full px-3 py-2 rounded-lg focus:outline-none transition-all"
                          style={{
                            backgroundColor: 'var(--bg-secondary)',
                            border: '1px solid var(--border-subtle)',
                            color: 'var(--text-primary)'
                          }}
                          placeholder={t("onboarding.printer.modelPlaceholder")}
                        />
                      )}
                    </div>
                  </div>
                </div>
              )}

              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={prevStep}
                  disabled={savingPrinter}
                  className="px-4 py-3 disabled:opacity-50 transition-colors"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  {t("onboarding.back")}
                </button>

                {!printerResult && (
                  <>
                    <button
                      type="button"
                      onClick={handleAddPrinter}
                      disabled={savingPrinter || !printerData.name.trim() || !printerData.model.trim()}
                      className="flex-1 py-3 rounded-lg font-medium disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                      style={{
                        background: 'linear-gradient(90deg, var(--primary), var(--primary-light))',
                        color: 'white'
                      }}
                    >
                      {savingPrinter ? t("onboarding.printer.adding") : t("onboarding.printer.add")}
                    </button>
                    <button
                      type="button"
                      onClick={skipPrinterStep}
                      disabled={savingPrinter}
                      className="px-4 py-3 rounded-lg disabled:opacity-50 transition-colors"
                      style={{
                        backgroundColor: 'var(--bg-secondary)',
                        border: '1px solid var(--border-subtle)',
                        color: 'var(--text-secondary)'
                      }}
                    >
                      {t("onboarding.skip")}
                    </button>
                  </>
                )}

                {printerResult && (
                  <button
                    type="button"
                    onClick={() => setCurrentStep(STEPS.COMPLETE)}
                    className="flex-1 py-3 rounded-lg font-medium transition-colors"
                    style={{
                      background: 'linear-gradient(90deg, var(--primary), var(--primary-light))',
                      color: 'white'
                    }}
                  >
                    {t("onboarding.continue")}
                  </button>
                )}
              </div>

              {/* Plain anchor (not react-router Link) is intentional here.
                  Clicking it mid-wizard abandons onboarding and navigates to
                  the printers page — the full-page reload is the right UX
                  because the user is explicitly leaving the setup flow. */}
              <p className="text-xs text-center" style={{ color: 'var(--text-secondary)' }}>
                {t("onboarding.printer.fleetHintBefore")}{" "}
                <a
                  href="/admin/printers"
                  className="underline"
                  style={{ color: 'var(--primary)' }}
                >
                  {t("onboarding.printer.fleetLink")}
                </a>{" "}
                {t("onboarding.printer.fleetHintAfter")}
              </p>
            </div>
          )}

          {/* Step 8: Complete */}
          {currentStep === STEPS.COMPLETE && (
            <div className="text-center space-y-6">
              <div className="text-6xl mb-4">🎉</div>
              <h2 className="text-2xl font-bold" style={{ color: 'var(--text-primary)' }}>
                {t("onboarding.complete.welcome")}
              </h2>
              <p style={{ color: 'var(--text-secondary)' }}>
                {t("onboarding.complete.body")}
              </p>
              <button
                onClick={handleComplete}
                className="w-full py-3 rounded-lg font-medium transition-colors"
                style={{
                  background: 'linear-gradient(90deg, var(--primary), var(--primary-light))',
                  color: 'white'
                }}
              >
                {t("onboarding.complete.goDashboard")}
              </button>
            </div>
          )}
        </div>

        {/* Footer */}
        <p className="text-center text-sm mt-6" style={{ color: 'var(--text-secondary)' }}>
          {t("onboarding.footer")}
        </p>
      </div>
    </div>
  );
}
