import { useCallback, useEffect, useRef, useState } from 'react'
import { Header, REPO_URL } from './components/Header'
import { Hero } from './components/Hero'
import { ScannerCard } from './components/ScannerCard'
import { CartCard } from './components/CartCard'
import { WhyCard } from './components/WhyCard'
import { SettingsModal } from './components/SettingsModal'
import { StorageNotice } from './components/StorageNotice'
import { Toast, type ToastMessage } from './components/Toast'
import { SparkIcon } from './components/icons'
import { t, type Lang } from './lib/i18n'
import {
  addManualItems,
  addScannedItems,
  clearItems,
  defaultCart,
  displayCart,
  removeItem,
  setDisplayCurrency,
  setQty,
  setRate,
  targetFromDisplay,
  updateCartItem,
  type CartState,
} from './lib/cart'
import { parseScanText, ParseError, type Currency, type ScanItem } from './lib/parse'
import { IDLE_SCAN, type DemoId, type ScanState } from './lib/scan'
import { prepareImage, ImageError, type PreparedImage } from './lib/image'
import { ApiError, requestScan, requestStatus } from './lib/api'
import {
  backupCartBeforeReplace,
  clearBackup,
  loadApiKey,
  loadCartReport,
  loadLang,
  saveApiKey,
  saveCart,
  saveLang,
  type CartLoadResult,
} from './lib/storage'
import { DEMO_SAMPLES } from './data/demoSamples'
import { scanSummaryText } from './lib/summary'
import {
  exportFileName,
  itemsToCsv,
  itemsToJson,
  type ExportFormat,
  type ExportSource,
} from './lib/export'
import { downloadTextFile } from './lib/download'
import { BASE_CURRENCY } from './lib/currency'

export default function App() {
  // Reading storage happens once, before React can save anything: that is where
  // a cart that cannot be read is copied to the backup key.
  const [initialLoad] = useState<CartLoadResult>(() => loadCartReport())
  const [lang, setLang] = useState<Lang>(loadLang)
  const [cart, setCart] = useState<CartState>(() => initialLoad.cart ?? defaultCart('USD'))
  const [storageNotice, setStorageNotice] = useState<CartLoadResult | null>(() =>
    initialLoad.issue || initialLoad.backup ? initialLoad : null,
  )
  const [apiKey, setApiKey] = useState<string>(loadApiKey)
  const [serverKey, setServerKey] = useState(false)
  const [model, setModel] = useState('grok-4.7')
  const [scan, setScan] = useState<ScanState>(IDLE_SCAN)
  const [added, setAdded] = useState<Record<string, boolean>>({})
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [toast, setToast] = useState<ToastMessage | null>(null)

  const toastTimer = useRef<number | null>(null)
  const demoTimer = useRef<number | null>(null)
  const abortRef = useRef<AbortController | null>(null)
  // When the original could not be backed up, the first save is held back so
  // the unreadable data is still there for the shopper to rescue. A later edit
  // (a new cart object) saves as usual.
  const holdFirstSave = useRef(Boolean(initialLoad.issue && !initialLoad.backup))
  const firstCart = useRef(cart)

  const notify = useCallback((text: string, kind: 'ok' | 'error' = 'ok') => {
    setToast({ id: Date.now(), kind, text })
    if (toastTimer.current) window.clearTimeout(toastTimer.current)
    toastTimer.current = window.setTimeout(() => setToast(null), kind === 'error' ? 4500 : 2600)
  }, [])

  useEffect(() => {
    if (holdFirstSave.current && cart === firstCart.current) return
    holdFirstSave.current = false
    saveCart(cart)
  }, [cart])

  useEffect(() => {
    saveLang(lang)
    // Screen readers choose a pronunciation from the page language.
    document.documentElement.lang = lang
  }, [lang])

  useEffect(() => {
    const controller = new AbortController()
    requestStatus(controller.signal).then((status) => {
      if (!status) return
      setServerKey(status.serverKey)
      setModel(status.model)
    })
    return () => controller.abort()
  }, [])

  useEffect(() => {
    return () => {
      if (toastTimer.current) window.clearTimeout(toastTimer.current)
      if (demoTimer.current) window.clearTimeout(demoTimer.current)
      abortRef.current?.abort()
    }
  }, [])

  const keyReady = Boolean(apiKey) || serverKey

  const handleFile = (file: File) => {
    void placeFile(file)
  }

  /**
   * Prepares and shows a photo. Returns it so callers can chain a scan, or null
   * when the file could not be decoded.
   */
  const placeFile = async (file: File): Promise<PreparedImage | null> => {
    if (demoTimer.current) window.clearTimeout(demoTimer.current)
    abortRef.current?.abort()
    try {
      const prepared = await prepareImage(file)
      setAdded({})
      setScan({
        ...IDLE_SCAN,
        status: 'ready',
        image: prepared.dataUrl,
        fileName: prepared.name,
      })
      return prepared
    } catch (error) {
      const code = error instanceof ImageError ? error.code : 'decode'
      notify(
        t(
          lang,
          code === 'too_large'
            ? 'scan.errTooLarge'
            : code === 'unsupported'
              ? 'scan.errUnsupported'
              : 'scan.errGeneric',
        ),
        'error',
      )
      return null
    }
  }

  /**
   * A screenshot pasted with Ctrl/⌘+V goes straight to the model when a key is
   * available; without one it waits as a preview, exactly like a chosen file.
   */
  const handlePaste = async (file: File) => {
    const prepared = await placeFile(file)
    if (prepared && keyReady) {
      await handleAnalyze({ image: prepared.dataUrl, fileName: prepared.name })
    }
  }

  const handleDemo = (id: DemoId) => {
    const sample = DEMO_SAMPLES.find((entry) => entry.id === id)
    if (!sample) return
    if (demoTimer.current) window.clearTimeout(demoTimer.current)
    abortRef.current?.abort()
    setAdded({})
    setScan({
      ...IDLE_SCAN,
      status: 'analyzing',
      image: sample.image,
      fileName: `${id}.png`,
      demoId: id,
    })
    demoTimer.current = window.setTimeout(() => {
      setCart((prev) => setDisplayCurrency(prev, sample.currency))
      setScan({
        ...IDLE_SCAN,
        status: 'done',
        image: sample.image,
        fileName: `${id}.png`,
        demoId: id,
        result: {
          currency: sample.currency,
          store: sample.store,
          date: sample.date,
          items: sample.items,
        },
        model: 'recorded sample',
        endpoint: 'sample',
        simulated: true,
      })
    }, 720)
  }

  const handleAnalyze = async (source?: { image: string; fileName: string | null }) => {
    const base: ScanState = source
      ? { ...IDLE_SCAN, status: 'ready', image: source.image, fileName: source.fileName }
      : scan
    if (!base.image || base.demoId) return
    if (!keyReady) {
      setScan({ ...base, status: 'error', errorCode: 'missing_key', errorDetail: null })
      return
    }
    const controller = new AbortController()
    abortRef.current = controller
    setScan({ ...base, status: 'analyzing', result: null, errorCode: null, errorDetail: null })

    try {
      const response = await requestScan({
        image: base.image,
        apiKey,
        lang,
        currency: cart.currency,
        signal: controller.signal,
      })

      let result
      try {
        result = parseScanText(response.text, cart.currency)
      } catch (error) {
        const code = error instanceof ParseError ? error.code : 'parse'
        setScan({ ...base, status: 'error', errorCode: code, errorDetail: null })
        notify(t(lang, code === 'no_items' ? 'scan.errNoItems' : 'scan.errParse'), 'error')
        return
      }

      setAdded({})
      setCart((prev) => setDisplayCurrency(prev, result.currency))
      setScan({
        ...base,
        status: 'done',
        result,
        model: response.model,
        endpoint: response.endpoint,
        simulated: false,
      })
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return
      const code = error instanceof ApiError ? error.code : 'network'
      const detail =
        error instanceof ApiError && error.message && error.message !== error.code ? error.message : null
      setScan({ ...base, status: 'error', errorCode: code, errorDetail: detail })
      notify(
        t(
          lang,
          code === 'invalid_key'
            ? 'scan.errInvalidKey'
            : code === 'missing_key'
              ? 'scan.errNoKey'
              : code === 'rate_limited'
                ? 'scan.errRate'
                : 'scan.errNetwork',
        ),
        'error',
      )
    } finally {
      abortRef.current = null
    }
  }

  const switchCurrency = (currency: Currency) => {
    // Only the display changes: the cart stores won amounts, so nothing is lost
    // and switching back and forth cannot drift.
    setCart((prev) => setDisplayCurrency(prev, currency))
  }

  const addScanned = (items: ScanItem[], resultCurrency: Currency, keys: string[] = []) => {
    if (items.length === 0) return
    const currencyChanged = resultCurrency !== cart.currency
    setCart((prev) => addScannedItems(prev, items, resultCurrency))
    if (keys.length > 0) {
      setAdded((prev) => {
        const next = { ...prev }
        for (const key of keys) next[key] = true
        return next
      })
    }
    if (currencyChanged) notify(t(lang, 'toast.currency', { currency: resultCurrency }))
    else notify(t(lang, 'toast.added', { count: items.length }))
  }

  const handleAddOne = (item: ScanItem, key: string) => {
    const currency = scan.result?.currency ?? cart.currency
    addScanned([item], currency, [key])
  }

  const handleAddAll = () => {
    if (!scan.result) return
    const keys = scan.result.items.map((_, index) => String(index))
    addScanned(scan.result.items, scan.result.currency, keys)
  }

  const handleCopySummary = () => {
    if (!scan.result) return
    const text = scanSummaryText(scan.result)
    if (!navigator.clipboard?.writeText) {
      notify(t(lang, 'toast.copyFailed'), 'error')
      return
    }
    navigator.clipboard.writeText(text).then(
      () => notify(t(lang, 'toast.copied')),
      () => notify(t(lang, 'toast.copyFailed'), 'error'),
    )
  }

  /**
   * Exports a scan result or the cart as CSV (Excel-ready) or JSON. A download
   * that the browser blocks surfaces as an error toast instead of silence.
   */
  const handleExport = (source: ExportSource, format: ExportFormat) => {
    const shown = displayCart(cart)
    const result = source === 'scan' ? scan.result : null
    const items = source === 'scan' ? (result?.items ?? []) : shown.items
    if (items.length === 0) return
    const currency = source === 'scan' ? (result?.currency ?? cart.currency) : shown.currency
    const now = new Date()
    // A converted cart is exported at its reference rate, so the file says so.
    const convertedCart = source === 'cart' && shown.converted
    const file = exportFileName(source, format, now, convertedCart ? currency : undefined)
    try {
      if (format === 'csv') {
        const csv = itemsToCsv(items, currency, {
          conversion: convertedCart
            ? { base: BASE_CURRENCY, rate: shown.rate, approximate: true }
            : undefined,
        })
        downloadTextFile(file, csv, 'text/csv;charset=utf-8')
      } else {
        const contents = itemsToJson(items, {
          source,
          currency,
          store: result?.store ?? null,
          date: result?.date ?? null,
          target: source === 'cart' ? shown.target : null,
          rate: source === 'cart' ? shown.rate : undefined,
          converted: source === 'cart' ? shown.converted : undefined,
          now,
        })
        downloadTextFile(file, contents, 'application/json;charset=utf-8')
      }
      notify(t(lang, 'toast.exported', { file }))
    } catch {
      notify(t(lang, 'toast.exportFailed'), 'error')
    }
  }

  const handleSaveKey = (key: string) => {
    const trimmed = key.trim()
    setApiKey(trimmed)
    saveApiKey(trimmed || null)
    setSettingsOpen(false)
    notify(trimmed ? t(lang, 'toast.keySaved') : t(lang, 'toast.keyRemoved'))
  }

  /**
   * Replaces the cart with one restored from a file. A cart that is not empty is
   * copied to the backup first and the notice is reopened, so the shopper's own
   * cart can still be downloaded after it leaves the screen.
   */
  const handleImport = (next: CartState) => {
    const replacing = cart.items.length > 0
    if (replacing) {
      const backup = backupCartBeforeReplace(cart)
      if (backup) setStorageNotice({ cart: next, issue: null, backup })
      notify(
        t(lang, backup ? 'toast.importedKept' : 'toast.imported', { count: next.items.length }),
      )
    } else {
      notify(t(lang, 'toast.imported', { count: next.items.length }))
    }
    setCart(next)
  }

  return (
    <div id="top">
      <Header
        lang={lang}
        keyReady={keyReady}
        onLang={setLang}
        onOpenSettings={() => setSettingsOpen(true)}
      />

      <main className="shell">
        {storageNotice ? (
          <StorageNotice
            lang={lang}
            load={storageNotice}
            onDismiss={() => setStorageNotice(null)}
            onClear={() => {
              clearBackup()
              setStorageNotice(null)
              notify(t(lang, 'toast.backupCleared'))
            }}
          />
        ) : null}

        <Hero lang={lang} model={model} demoOnly={!keyReady} />

        <div className="layout">
          <div className="col-scan">
            <ScannerCard
              lang={lang}
              scan={scan}
              currency={cart.currency}
              keyReady={keyReady}
              serverKey={serverKey}
              added={added}
              onFile={handleFile}
              onPaste={handlePaste}
              onCopySummary={handleCopySummary}
              onExport={(format) => handleExport('scan', format)}
              onDemo={handleDemo}
              onAnalyze={handleAnalyze}
              onAdd={handleAddAll}
              onAddOne={handleAddOne}
              onOpenSettings={() => setSettingsOpen(true)}
              onReset={() => {
                if (demoTimer.current) window.clearTimeout(demoTimer.current)
                abortRef.current?.abort()
                setAdded({})
                setScan(IDLE_SCAN)
              }}
            />
          </div>

          <aside className="col-cart">
            <CartCard
              lang={lang}
              cart={cart}
              onCurrency={switchCurrency}
              onTarget={(value) =>
                setCart((prev) => ({
                  ...prev,
                  target: targetFromDisplay(value, prev.currency, prev.rate),
                }))
              }
              onRate={(rate) => setCart((prev) => setRate(prev, rate))}
              onQty={(id, qty) => setCart((prev) => ({ ...prev, items: setQty(prev.items, id, qty) }))}
              onRemove={(id) => setCart((prev) => ({ ...prev, items: removeItem(prev.items, id) }))}
              onUpdate={(id, patch) => setCart((prev) => updateCartItem(prev, id, patch))}
              onAddManual={(item) => setCart((prev) => addManualItems(prev, [item]))}
              onExport={(format) => handleExport('cart', format)}
              onImport={handleImport}
              onClear={() => {
                setCart((prev) => ({ ...prev, items: clearItems() }))
                notify(t(lang, 'toast.cleared'))
              }}
            />
          </aside>

          <div className="col-why">
            <WhyCard lang={lang} />
          </div>
        </div>
      </main>

      <footer className="site-footer">
        <div className="footer-inner">
          <span>{t(lang, 'footer.license')}</span>
          <span className="dot-sep" aria-hidden>
            ·
          </span>
          <span>{t(lang, 'footer.built')}</span>
          <span className="dot-sep" aria-hidden>
            ·
          </span>
          <a href={REPO_URL} target="_blank" rel="noreferrer noopener">
            paynumlee001-dev/snapcarton
          </a>
          <span className="grow" />
          <span className="model-chip" style={{ boxShadow: 'none', background: 'transparent', border: 0 }}>
            <SparkIcon size={13} /> {model}
          </span>
        </div>
      </footer>

      <SettingsModal
        lang={lang}
        open={settingsOpen}
        apiKey={apiKey}
        serverKey={serverKey}
        model={model}
        onClose={() => setSettingsOpen(false)}
        onSave={handleSaveKey}
      />

      <Toast toast={toast} />
    </div>
  )
}
