/* src/POS.tsx */
import React, { useState, useEffect, useCallback, useRef } from 'react';
import useAuth from './authStore';
import { getBranding, logoSrc, subscribeBranding, type Branding } from './branding';
import PrintPreviewDialog from './PrintPreviewDialog';
import { commissionFromNet, evaluateDualValue, toRupiahInt } from 'vyapara-shared';

const vyapara = (window as any).vyapara;

type CartItem = {
  productId: string;
  productName: string;
  quantity: number;
  price: number;
  subtotal: number;
  discountAmount: number;
};

type PaymentLine = {
  method: string;
  amount: number;
};

const PAYMENT_METHODS = [
  { value: 'cash', label: 'Tunai', hint: 'Kas' },
  { value: 'qris', label: 'QRIS', hint: 'QR' },
  { value: 'transfer', label: 'Transfer', hint: 'Bank' },
  { value: 'debit', label: 'Debit', hint: 'Kartu' },
  { value: 'credit', label: 'Kredit', hint: 'Piutang' },
];

// deterministic hue from product id/name for image placeholder
function hueFromString(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 360;
  return h;
}
function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return (parts[0]![0]! + parts[parts.length - 1]![0]!).toUpperCase();
}
const idr = (n: number) => `Rp ${n.toLocaleString('id-ID')}`;
const rupiahInputValue = (n: number) => n > 0 ? n.toLocaleString('id-ID') : '';
const parseRupiahInput = (value: string) => {
  const digits = value.replace(/[^0-9]/g, '');
  return digits ? Math.round(Number(digits)) : 0;
};
const paymentMethodName = (method: string) => PAYMENT_METHODS.find((item) => item.value === method)?.label ?? method;
const effectiveUnitPrice = (product: { price: number; wholesalePrice?: number; wholesaleMinQty?: number }, qty: number) => {
  if (product.wholesalePrice && product.wholesalePrice > 0 && qty >= (product.wholesaleMinQty ?? 10)) {
    return product.wholesalePrice;
  }
  return product.price;
};

const POS: React.FC = () => {
  const { user } = useAuth();
  const [branding, setBranding] = useState<Branding>(getBranding());
  const [products, setProducts] = useState<any[]>([]);
  const [categories, setCategories] = useState<any[]>([]);
  const [activeCat, setActiveCat] = useState<string | null>(null);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [quantityDrafts, setQuantityDrafts] = useState<Record<string, string>>({});
  const [search, setSearch] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('cash');
  const [paymentAmount, setPaymentAmount] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [checkoutReviewOpen, setCheckoutReviewOpen] = useState(false);
  const [receipt, setReceipt] = useState<any | null>(null);
  const [printPreview, setPrintPreview] = useState<{
    document: 'receipt' | 'invoice' | 'deliveryOrder';
    title: string;
    html: string;
    payload: unknown;
  } | null>(null);
  const [previewPrinting, setPreviewPrinting] = useState(false);
  const [doLoading, setDoLoading] = useState(false);
  const [invLoading, setInvLoading] = useState(false);
  const [customers, setCustomers] = useState<any[]>([]);
  const [customerQuery, setCustomerQuery] = useState('');
  const [customerMenuOpen, setCustomerMenuOpen] = useState(false);
  const [selectedCustomer, setSelectedCustomer] = useState<any | null>(null);
  const [customerSaving, setCustomerSaving] = useState(false);
  const [customerSaveMessage, setCustomerSaveMessage] = useState<string | null>(null);
  const [customerSaveError, setCustomerSaveError] = useState(false);
  const customerCreateRequests = useRef(new Map<string, Promise<any>>());
  const [useLoyalty, setUseLoyalty] = useState(false);
  const [loyaltyRedeemAmount, setLoyaltyRedeemAmount] = useState(100);
  const [loyaltyEarnAmount, setLoyaltyEarnAmount] = useState(10000);

  useEffect(() => subscribeBranding(setBranding), []);

  useEffect(() => {
    vyapara?.getCustomers?.({ token: '', includeInactive: false, limit: 500 }).then((res: any) => {
      if (res?.ok) setCustomers(Array.isArray(res.data) ? res.data : []);
    }).catch(() => {});
    vyapara?.settingsList?.().then((res: any) => {
      const list = res?.data ?? [];
      const find = (k: string) => Number(list.find((x: any) => x.key === k)?.value);
      const redeem = find('loyalty_redeem_amount');
      const earn = find('loyalty_earn_amount');
      if (Number.isFinite(redeem) && redeem > 0) setLoyaltyRedeemAmount(redeem);
      if (Number.isFinite(earn) && earn > 0) setLoyaltyEarnAmount(earn);
    }).catch(() => {});
  }, []);

  const [doDmLoading, setDoDmLoading] = useState(false);
  const [discountPct, setDiscountPct] = useState(0);
  const [discountManual, setDiscountManual] = useState('');
  const [taxRateBps, setTaxRateBps] = useState(0);
  const [invoiceAmountDraft, setInvoiceAmountDraft] = useState('');
  const [resellerCommissionDraft, setResellerCommissionDraft] = useState('');
  const [resellerName, setResellerName] = useState('');
  const [invoiceAmountManuallyEdited, setInvoiceAmountManuallyEdited] = useState(false);

  const subtotal = cart.reduce((sum, item) => sum + item.subtotal, 0);
  const itemDiscountAmount = cart.reduce((sum, item) => sum + item.discountAmount, 0);
  const discountableSubtotal = Math.max(0, subtotal - itemDiscountAmount);
  const discountFromPct = Math.round((discountableSubtotal * discountPct) / 100);
  const discountFromManual = parseInt(discountManual, 10) || 0;
  const manualDiscount = Math.min(discountableSubtotal, discountPct > 0 ? discountFromPct : discountFromManual);
  const loyaltyPoints = selectedCustomer?.loyaltyPoints ?? 0;
  const loyaltyRedeemValue = useLoyalty ? Math.min(loyaltyPoints * loyaltyRedeemAmount, Math.max(0, discountableSubtotal - manualDiscount)) : 0;
  const discountAmount = itemDiscountAmount + manualDiscount + loyaltyRedeemValue;
  const taxAmount = Math.round((Math.max(0, subtotal - discountAmount) * taxRateBps) / 10_000);
  const total = subtotal - discountAmount + taxAmount;
  // Nilai Invoice & Reseller. Invoice follows the POS total until the cashier edits it, and the
  // store's net value is always derived as invoice − commission (see vyapara-shared evaluateDualValue).
  const resellerCommission = toRupiahInt(parseRupiahInput(resellerCommissionDraft));
  const invoiceAmount = invoiceAmountManuallyEdited ? toRupiahInt(parseRupiahInput(invoiceAmountDraft)) : total;
  const dualValue = evaluateDualValue({ posTotal: total, invoiceAmount, commission: resellerCommission });
  const invoiceNetAmount = dualValue.netStoreAmount;
  const dualValueValid = dualValue.valid;
  const dualValueError = dualValue.error;
  const paid = paymentMethod === 'cash' ? (parseInt(paymentAmount, 10) || 0) : total;
  const change = Math.max(0, paid - total);
  const setNetStoreFromInput = (raw: string) => {
    // Typing the store's net value first: komisi = invoice − bersih (clamped to 0…invoice).
    setResellerCommissionDraft(rupiahInputValue(commissionFromNet(invoiceAmount, parseRupiahInput(raw))));
  };
  const resetInvoiceToPos = () => {
    setInvoiceAmountManuallyEdited(false);
    setInvoiceAmountDraft('');
  };
  const filteredCustomers = customers
    .filter((c) => !customerQuery || `${c.name} ${c.code ?? ''} ${c.phone ?? ''}`.toLowerCase().includes(customerQuery.toLowerCase()))
    .slice(0, 8);
  const cartQty = cart.reduce((sum, item) => sum + item.quantity, 0);

  const loadProducts = useCallback(async () => {
    const result = await vyapara.getProducts({ token: '', includeInactive: false });
    if (result.ok) {
      setProducts(result.data);
    } else {
      setError(result.error.message);
    }
  }, []);

  useEffect(() => {
    vyapara.getSettings?.({ token: '' }).then((res: any) => {
      if (res?.ok && res.data) setTaxRateBps(Number(res.data.taxRateBps) || 0);
    }).catch(() => {});
  }, []);

  useEffect(() => {
    loadProducts();
    void (async () => {
      try {
        const cats = await vyapara.getCategories();
        if (cats?.ok && Array.isArray(cats.data)) setCategories(cats.data);
      } catch { /* ignore */ }
    })();
  }, [loadProducts]);

  const filtered = products.filter((p) => {
    if (activeCat && p.categoryId !== activeCat) return false;
    if (!search) return true;
    return p.name.toLowerCase().includes(search.toLowerCase()) || (p.sku || '').toLowerCase().includes(search.toLowerCase());
  });

  const addToCart = (product: any) => {
    const existing = cart.find((item) => item.productId === product.id);
    if (existing) {
      setCart(
        cart.map((item) =>
          item.productId === product.id
            ? { ...item, quantity: item.quantity + 1, subtotal: (item.quantity + 1) * item.price }
            : item,
        ),
      );
    } else {
      const eff = effectiveUnitPrice(product, 1);
      setCart([...cart, { productId: product.id, productName: product.name, quantity: 1, price: eff, subtotal: eff, discountAmount: 0 }]);
    }
  };

  const removeFromCart = (productId: string) => {
    setCart(cart.filter((item) => item.productId !== productId));
    setQuantityDrafts((current) => {
      const next = { ...current };
      delete next[productId];
      return next;
    });
  };

  const clearCart = useCallback(() => {
    setCart([]);
    setQuantityDrafts({});
    setInvoiceAmountDraft('');
    setResellerCommissionDraft('');
    setResellerName('');
    setInvoiceAmountManuallyEdited(false);
  }, []);

  const setQuantity = (productId: string, quantity: number) => {
    if (!Number.isFinite(quantity) || quantity <= 0) return;
    setCart((current) => current.map((item) => {
      if (item.productId !== productId) return item;
      const product = products.find((entry) => entry.id === productId);
      const price = product ? effectiveUnitPrice(product, quantity) : item.price;
      const subtotal = quantity * price;
      return { ...item, quantity, price, subtotal, discountAmount: Math.min(item.discountAmount, subtotal) };
    }));
  };

  const setItemDiscount = (productId: string, discountAmount: number) => {
    setCart((current) => current.map((item) => {
      if (item.productId !== productId) return item;
      const normalized = Number.isFinite(discountAmount) ? Math.max(0, Math.floor(discountAmount)) : 0;
      return { ...item, discountAmount: Math.min(normalized, item.subtotal) };
    }));
  };

  const changeQuantity = (productId: string, delta: number) => {
    const item = cart.find((entry) => entry.productId === productId);
    if (!item) return;
    const newQuantity = item.quantity + delta;
    if (newQuantity <= 0) {
      removeFromCart(productId);
      return;
    }
    setQuantity(productId, newQuantity);
  };

  const saveCustomerName = useCallback(async (rawName: string) => {
    const name = rawName.trim();
    if (name.length === 0) return null;
    if (name.length < 2) {
      const message = 'Nama pelanggan minimal 2 karakter';
      setCustomerSaveMessage(message);
      setCustomerSaveError(true);
      setError(message);
      return null;
    }
    const key = name.toLocaleLowerCase('id-ID');
    const existing = customers.find((customer) => customer.name.trim().toLocaleLowerCase('id-ID') === key);
    if (existing) {
      setSelectedCustomer(existing);
      setCustomerQuery('');
      setCustomerMenuOpen(false);
      setCustomerSaveMessage(`${existing.name} dipilih dari daftar pelanggan.`);
      setCustomerSaveError(false);
      return existing;
    }

    let request = customerCreateRequests.current.get(key);
    if (!request) {
      request = (async () => {
        const result = await vyapara.createCustomer({ token: '', name });
        if (!result?.ok || !result.data?.id) {
          throw new Error(result?.error?.message ?? 'Gagal menyimpan pelanggan baru');
        }
        setCustomers((current) => (
          current.some((customer) => customer.id === result.data.id) ? current : [...current, result.data]
        ));
        return result.data;
      })();
      customerCreateRequests.current.set(key, request);
    }

    setCustomerSaving(true);
    setCustomerSaveMessage(null);
    try {
      const customer = await request;
      setSelectedCustomer(customer);
      setCustomerQuery('');
      setCustomerMenuOpen(false);
      setCustomerSaveMessage(`${customer.name} tersimpan otomatis di daftar pelanggan.`);
      setCustomerSaveError(false);
      return customer;
    } catch (err: any) {
      const message = err?.message || 'Gagal menyimpan pelanggan baru';
      setCustomerSaveMessage(message);
      setCustomerSaveError(true);
      setError(message);
      return null;
    } finally {
      if (customerCreateRequests.current.get(key) === request) {
        customerCreateRequests.current.delete(key);
      }
      setCustomerSaving(customerCreateRequests.current.size > 0);
    }
  }, [customers]);

  const handleCheckout = useCallback(async () => {
    if (loading || cart.length === 0) return;
    if (paymentMethod === 'cash' && paid < total) {
      setError('Jumlah pembayaran kurang dari total transaksi');
      return;
    }
    if (!dualValueValid) {
      setError(dualValueError ?? 'Nilai invoice dan komisi reseller tidak valid');
      return;
    }
    setError(null);
    setLoading(true);
    try {
      let customerForTransaction = selectedCustomer;
      if (!customerForTransaction && customerQuery.trim()) {
        customerForTransaction = await saveCustomerName(customerQuery);
        if (!customerForTransaction) return;
      }
      const idempotencyKey = crypto.randomUUID();
      const payments: PaymentLine[] = [{ method: paymentMethod, amount: paid }];
      const result = await vyapara.createTransaction({
        token: '',
        idempotencyKey,
        items: cart.map((item) => ({ productId: item.productId, quantity: item.quantity, discountAmount: item.discountAmount })),
        discountAmount: manualDiscount + loyaltyRedeemValue,
        payments,
        notes: '',
        customerId: customerForTransaction?.id || undefined,
        loyaltyPointsRedeemed: useLoyalty && customerForTransaction ? customerForTransaction.loyaltyPoints : undefined,
        invoiceAmount,
        resellerCommission,
        resellerName: resellerName.trim() || undefined,
        netStoreAmount: invoiceNetAmount,
      });
      if (result.ok) {
        setReceipt(result.data);
        clearCart();
        setPaymentAmount('');
        setCheckoutReviewOpen(false);
      } else {
        setError(result.error.message);
      }
    } catch (err: any) {
      setError(err.message || 'Gagal checkout');
    } finally {
      setLoading(false);
    }
  }, [cart, clearCart, customerQuery, dualValueError, dualValueValid, invoiceAmount, invoiceNetAmount, loading, loyaltyRedeemValue, manualDiscount, paid, paymentMethod, resellerCommission, resellerName, saveCustomerName, selectedCustomer, total, useLoyalty]);

  const openCheckoutReview = useCallback(() => {
    if (loading || cart.length === 0) return;
    if (paymentMethod === 'cash' && paid < total) {
      setError('Jumlah pembayaran kurang dari total transaksi');
      return;
    }
    // The invoice/commission section lives inside the review modal, so an invalid value only
    // blocks the final confirmation — the cashier must be able to open the modal to fix it.
    setError(null);
    setCheckoutReviewOpen(true);
  }, [cart.length, loading, paid, paymentMethod, total]);

  const cancelDraftOrder = () => {
    if (loading || !window.confirm('Batalkan pesanan ini dan kosongkan seluruh keranjang?')) return;
    clearCart();
    setPaymentAmount('');
    setDiscountPct(0);
    setDiscountManual('');
    setSelectedCustomer(null);
    setCustomerQuery('');
    setCustomerSaveMessage(null);
    setCustomerSaveError(false);
    setUseLoyalty(false);
    setCheckoutReviewOpen(false);
  };

  useEffect(() => {
    const handlePaymentShortcut = (event: KeyboardEvent) => {
      if (event.key !== 'F10' || event.repeat) return;
      event.preventDefault();
      void openCheckoutReview();
    };
    window.addEventListener('keydown', handlePaymentShortcut);
    return () => window.removeEventListener('keydown', handlePaymentShortcut);
  }, [openCheckoutReview]);

  const buildReceiptPayload = () => {
    if (!receipt) return null;
    const items = (receipt.items ?? []).map((i: any) => ({ name: i.productName ?? 'Item', qty: i.quantity ?? 1, unitPrice: i.price ?? Math.round((i.subtotal ?? 0) / (i.quantity ?? 1)), subtotal: i.subtotal ?? 0 }));
    const subtotal = items.reduce((sum: number, i: any) => sum + Math.round(i.subtotal), 0);
    return {
      storeName: branding.appName,
      tagline: branding.tagline,
      footer: branding.receiptFooter,
      transactionNumber: receipt.transactionNumber,
      date: new Date(receipt.createdAt).toLocaleString('id-ID'),
      cashier: user?.name ?? '-',
      customerName: receipt.customerName ?? null,
      items,
      subtotal,
      discount: receipt.discountAmount ?? 0,
      total: receipt.totalAmount,
      invoiceAmount: receipt.invoiceAmount ?? receipt.totalAmount,
      resellerCommission: receipt.resellerCommission ?? 0,
      netAmount: receipt.netAmount ?? receipt.totalAmount,
      payments: [{ method: paymentMethod, amount: receipt.paymentAmount }],
      change: receipt.changeAmount ?? 0,
    };
  };

  const openPrintPreview = async (document: 'receipt' | 'invoice' | 'deliveryOrder', payload: unknown) => {
    const result = await vyapara.printPreview({ token: '', document, payload });
    if (!result?.ok || typeof result.data?.html !== 'string') {
      throw new Error(result?.error?.message ?? 'Gagal membuat pratinjau cetak');
    }
    const title = document === 'receipt' ? 'Struk' : document === 'invoice' ? 'Invoice' : 'Delivery Order';
    setPrintPreview({ document, title, payload, html: result.data.html });
  };

  const printPreviewDocument = async () => {
    if (!printPreview) return;
    setPreviewPrinting(true);
    setError(null);
    try {
      const request = { token: '', payload: printPreview.payload };
      const result = printPreview.document === 'receipt'
        ? await vyapara.printReceipt(request)
        : printPreview.document === 'invoice'
          ? await vyapara.printInvoice(request)
          : await vyapara.printDeliveryOrder(request);
      if (!result?.ok) {
        setError(result?.error?.message ?? 'Gagal mencetak dokumen');
        return;
      }
      setPrintPreview(null);
    } catch (err: any) {
      setError(err?.message || 'Gagal mencetak dokumen');
    } finally {
      setPreviewPrinting(false);
    }
  };

  const printReceipt = async () => {
    if (!receipt) return;
    try {
      const payload = buildReceiptPayload();
      if (payload) await openPrintPreview('receipt', payload);
    } catch (err: any) {
      setError(err.message || 'Gagal mencetak struk');
    }
  };

  const printInvoice = async () => {
    if (!receipt) return;
    setInvLoading(true);
    setError(null);
    try {
      const payload = { ...buildReceiptPayload(), dueDate: null };
      await openPrintPreview('invoice', payload);
    } catch (err: any) {
      setError(err.message || 'Gagal membuat pratinjau invoice');
    } finally {
      setInvLoading(false);
    }
  };

  const printDeliveryOrderDotMatrix = async () => {
    if (!receipt) return;
    setDoDmLoading(true);
    setError(null);
    try {
      const res = await vyapara.getDeliveryOrder({ token: '', transactionId: receipt.id });
      if (!res?.ok || !res.data) { setError(res?.error?.message ?? 'Gagal memuat delivery order'); return; }
      const d = res.data;
      const payload = {
        storeName: branding.appName,
        tagline: branding.tagline,
        footer: branding.receiptFooter,
        transactionNumber: d.transactionNumber,
        date: new Date(d.createdAt).toLocaleString('id-ID'),
        cashier: user?.name ?? '-',
        customerName: d.customerName ?? null,
        customerPhone: d.customerPhone ?? null,
        customerAddress: d.customerAddress ?? null,
        customerCity: d.customerCity ?? null,
        paymentMethod: d.paymentMethod ?? '',
        payments: d.payments ?? [],
        items: d.items.map((i: any) => ({ productName: i.productName, quantity: i.quantity, unitPrice: i.unitPrice, subtotal: i.subtotal })),
        subtotal: d.subtotal,
        notes: d.notes ?? null,
      };
      await openPrintPreview('deliveryOrder', payload);
    } catch (err: any) {
      setError(err.message || 'Gagal membuat pratinjau DO');
    } finally {
      setDoDmLoading(false);
    }
  };

  const printDeliveryOrder = async () => {
    if (!receipt) return;
    setDoLoading(true);
    setError(null);
    try {
      const res = await vyapara.getDeliveryOrder({ token: '', transactionId: receipt.id });
      if (!res?.ok || !res.data) {
        setError(res?.error?.message ?? 'Gagal memuat delivery order');
        return;
      }
      const d = res.data;
      await openPrintPreview('deliveryOrder', {
        storeName: branding.appName,
        tagline: branding.tagline,
        footer: branding.receiptFooter,
        transactionNumber: d.transactionNumber,
        date: new Date(d.createdAt).toLocaleString('id-ID'),
        cashier: user?.name ?? '-',
        customerName: d.customerName ?? null,
        customerPhone: d.customerPhone ?? null,
        customerAddress: d.customerAddress ?? null,
        customerCity: d.customerCity ?? null,
        paymentMethod: d.paymentMethod ?? '',
        payments: d.payments ?? [],
        items: d.items.map((item: any) => ({
          productName: item.productName,
          quantity: item.quantity,
          unitPrice: item.unitPrice,
          subtotal: item.subtotal,
        })),
        subtotal: d.subtotal,
        notes: d.notes ?? null,
      });
    } catch (err: any) {
      setError(err.message || 'Gagal membuat pratinjau delivery order');
    } finally {
      setDoLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-vyapara-surface text-vyapara-text font-inter">
      <header className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-vyapara-navy leading-tight">Transaksi &amp; Pesanan</h1>
          <p className="text-[11px] text-vyapara-secondary">Kasir (POS) — transaksi tunai dan non-tunai</p>
        </div>
        <button
          onClick={clearCart}
          title="Kosongkan keranjang"
          className="text-[10px] uppercase tracking-wider font-semibold text-vyapara-secondary bg-white border border-vyapara-border rounded-full px-3 py-1.5 hover:text-vyapara-red hover:border-vyapara-red transition-colors"
        >
          Kosongkan ({cartQty})
        </button>
      </header>

      {error && (
        <div className="mb-4 p-4 rounded-xl bg-red-50 border border-red-200 text-red-800 text-sm">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* ==== LEFT: catalogue ==== */}
        <div className="lg:col-span-7">
          <div className="bg-white rounded-2xl border border-vyapara-border shadow-sm overflow-hidden flex flex-col">
            <div className="p-4 border-b border-vyapara-border space-y-3">
              <div className="relative">
                <svg className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-vyapara-secondary" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><circle cx="11" cy="11" r="7" /><path d="M21 21l-4.3-4.3" /></svg>
                <input
                  type="text"
                  autoFocus
                  placeholder="Cari produk atau layanan…"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="w-full pl-10 pr-4 py-2.5 border border-vyapara-border rounded-xl outline-none focus:ring-2 focus:ring-vyapara-blue text-sm"
                />
              </div>
              <div className="flex gap-2 overflow-x-auto pb-1 -mb-1">
                <button
                  onClick={() => setActiveCat(null)}
                  className={`shrink-0 text-[11px] font-semibold rounded-full px-3 py-1.5 transition-colors ${activeCat === null ? 'bg-vyapara-navy text-white' : 'bg-vyapara-surface text-vyapara-secondary hover:bg-vyapara-light-blue'}`}
                >
                  Semua
                </button>
                {categories.map((c) => (
                  <button
                    key={c.id}
                    onClick={() => setActiveCat(c.id)}
                    className={`shrink-0 text-[11px] font-semibold rounded-full px-3 py-1.5 transition-colors ${activeCat === c.id ? 'bg-vyapara-navy text-white' : 'bg-vyapara-surface text-vyapara-secondary hover:bg-vyapara-light-blue'}`}
                  >
                    {c.name}
                  </button>
                ))}
              </div>
            </div>

            <div className="overflow-y-auto max-h-[520px] p-3">
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {filtered.map((product) => (
                  <button
                    key={product.id}
                    onClick={() => addToCart(product)}
                    className="group text-left bg-vyapara-surface hover:bg-white rounded-xl border border-vyapara-border hover:border-vyapara-blue hover:shadow-md transition-all p-2.5 focus:outline-none focus:ring-2 focus:ring-vyapara-blue"
                  >
                    <div
                      className="h-20 rounded-lg mb-2 flex items-center justify-center text-white text-xl font-extrabold tracking-wide select-none"
                      style={{ background: `linear-gradient(135deg, hsl(${hueFromString(product.id)} 65% 55%) 0%, hsl(${hueFromString(product.id)} 70% 40%) 100%)` }}
                    >
                      {initials(product.name)}
                    </div>
                    <div className="text-[12px] font-semibold text-vyapara-text leading-tight line-clamp-2 min-h-[2em]">{product.name}</div>
                    <div className="mt-1 flex items-end justify-between gap-1">
                      <div className="text-[13px] font-extrabold text-vyapara-navy">{idr(product.price)}</div>
                      <span className="text-[9px] uppercase font-bold text-white bg-vyapara-blue group-hover:bg-vyapara-navy rounded-full w-5 h-5 flex items-center justify-center transition-colors">+</span>
                    </div>
                    <div className="text-[9px] text-vyapara-secondary mt-0.5">{typeof product.stock === 'number' ? `Stok: ${product.stock}` : product.sku ?? product.barcode ?? '-'}</div>
                  </button>
                ))}
                {filtered.length === 0 && (
                  <div className="col-span-full py-10 text-center text-vyapara-secondary text-sm">Produk tidak ditemukan</div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* ==== RIGHT: order panel ==== */}
        <div className="lg:col-span-5">
          <div className="bg-white rounded-2xl border border-vyapara-border shadow-sm overflow-hidden flex flex-col h-full">
            {/* header */}
            <div className="px-4 py-3 border-b border-vyapara-border flex items-center justify-between">
              <div className="flex items-center gap-2">
                <svg className="w-5 h-5 text-vyapara-navy" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M6 6h15l-1.5 9h-12z" /><path d="M6 6L5.2 3H3" /><circle cx="10" cy="19" r="1.5" /><circle cx="17" cy="19" r="1.5" /></svg>
                <h2 className="font-extrabold text-vyapara-navy">Keranjang Pesanan</h2>
                {cart.length > 0 && <span className="text-[10px] font-bold text-vyapara-navy bg-vyapara-light-blue border border-vyapara-blue rounded-full px-2 py-0.5">{cartQty} item</span>}
              </div>
              <span className="text-[10px] uppercase font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-full px-2 py-0.5">Dalam Proses</span>
            </div>

            {/* table */}
            <div className="overflow-y-auto max-h-[300px] p-3 flex-1">
              {cart.length === 0 ? (
                <div className="text-center text-vyapara-secondary py-10 text-sm">Keranjang kosong</div>
              ) : (
                <table className="w-full text-[11px]">
                  <thead>
                    <tr className="text-left text-[9px] uppercase tracking-wider text-vyapara-secondary">
                      <th className="pb-2 pr-2">Item</th>
                      <th className="pb-2 px-1 text-center">Qty</th>
                      <th className="pb-2 px-1 text-right">Harga</th>
                      <th className="pb-2 px-1 text-right">Potongan</th>
                      <th className="pb-2 pl-2 text-right">Subtotal</th>
                      <th className="pb-2"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-vyapara-border">
                    {cart.map((item) => (
                      <tr key={item.productId} className="align-top">
                        <td className="py-1.5 pr-1">
                          <p className="font-semibold text-vyapara-text leading-tight">{item.productName}</p>
                        </td>
                        <td className="py-1.5 px-1">
                          <div className="flex items-center justify-center gap-1">
                            <button onClick={() => changeQuantity(item.productId, -1)} aria-label={`Kurangi jumlah ${item.productName}`} className="w-5 h-5 rounded bg-vyapara-surface hover:bg-vyapara-blue hover:text-white text-xs font-bold flex items-center justify-center">−</button>
                            <input
                              aria-label={`Jumlah ${item.productName}`}
                              type="number"
                              min="0.01"
                              step="any"
                              value={quantityDrafts[item.productId] ?? String(item.quantity)}
                              onChange={(event) => {
                                const value = event.target.value;
                                setQuantityDrafts((current) => ({ ...current, [item.productId]: value }));
                              }}
                              onBlur={() => {
                                const value = quantityDrafts[item.productId];
                                if (value !== undefined) {
                                  const quantity = Number(value);
                                  if (Number.isFinite(quantity) && quantity > 0) {
                                    setQuantity(item.productId, quantity);
                                  }
                                }
                                setQuantityDrafts((current) => {
                                  const next = { ...current };
                                  delete next[item.productId];
                                  return next;
                                });
                              }}
                              onKeyDown={(event) => {
                                if (event.key === 'Enter') {
                                  const value = quantityDrafts[item.productId];
                                  if (value !== undefined) {
                                    const quantity = Number(value);
                                    if (Number.isFinite(quantity) && quantity > 0) {
                                      setQuantity(item.productId, quantity);
                                    }
                                  }
                                  setQuantityDrafts((current) => {
                                    const next = { ...current };
                                    delete next[item.productId];
                                    return next;
                                  });
                                }
                              }}
                              className="w-14 rounded border border-vyapara-border px-1 py-0.5 text-center font-semibold outline-none focus:border-vyapara-blue"
                            />
                            <button onClick={() => changeQuantity(item.productId, 1)} aria-label={`Tambah jumlah ${item.productName}`} className="w-5 h-5 rounded bg-vyapara-surface hover:bg-vyapara-blue hover:text-white text-xs font-bold flex items-center justify-center">+</button>
                          </div>
                        </td>
                        <td className="py-1.5 px-1 text-right font-medium text-vyapara-text">{idr(item.price)}</td>
                        <td className="py-1.5 px-1 text-right">
                          <input
                            aria-label={`Potongan ${item.productName}`}
                            type="number"
                            min={0}
                            max={item.subtotal}
                            step={1}
                            value={item.discountAmount || ''}
                            placeholder="0"
                            onChange={(event) => setItemDiscount(item.productId, parseInt(event.target.value, 10) || 0)}
                            className="w-20 rounded border border-vyapara-border px-1 py-0.5 text-right text-[10px] outline-none focus:border-vyapara-blue"
                          />
                        </td>
                        <td className="py-1.5 pl-2 text-right font-bold text-vyapara-navy">{idr(item.subtotal)}</td>
                        <td className="py-1.5 pl-1 text-right">
                          <button onClick={() => removeFromCart(item.productId)} title="Hapus item" className="text-vyapara-red hover:bg-red-50 rounded p-1">
                            <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M6 7h12M9 7V5a1 1 0 011-1h4a1 1 0 011 1v2m-7 0v12a2 2 0 002 2h4a2 2 0 002-2V7" /></svg>
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>

            {/* totals */}
            <div className="px-4 py-3 border-t border-vyapara-border space-y-1.5 text-[12px]">
              <div className="flex justify-between"><span className="text-vyapara-secondary">Subtotal</span><span className="font-medium">{idr(subtotal)}</span></div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-vyapara-secondary whitespace-nowrap">Diskon</span>
                <div className="flex items-center gap-1.5">
                  {[0, 5, 10, 15].map((pct) => (
                    <button
                      key={pct}
                      onClick={() => { setDiscountPct(pct); if (pct === 0) setDiscountManual(''); }}
                      className={`px-2 py-0.5 rounded text-[10px] font-bold border ${discountPct === pct && discountManual === '' ? 'bg-vyapara-navy text-white border-vyapara-navy' : 'text-vyapara-text border-vyapara-border hover:border-vyapara-blue'}`}
                    >
                      {pct}%
                    </button>
                  ))}
                  <input
                    type="number"
                    value={discountManual}
                    onChange={(e) => { setDiscountManual(e.target.value); setDiscountPct(0); }}
                    placeholder="Rp"
                    min={0}
                    className="w-20 px-2 py-0.5 text-right text-[11px] border border-vyapara-border rounded outline-none focus:ring-1 focus:ring-vyapara-blue"
                  />
                </div>
              </div>
              {itemDiscountAmount > 0 && (
                <div className="flex justify-between text-emerald-700"><span>Potongan per item</span><span className="font-semibold">− {idr(itemDiscountAmount)}</span></div>
              )}
              {manualDiscount > 0 && (
                <div className="flex justify-between text-emerald-700"><span>Diskon diterapkan</span><span className="font-semibold">− {idr(manualDiscount)}</span></div>
              )}
              {loyaltyRedeemValue > 0 && (
                <div className="flex justify-between text-emerald-700"><span>Diskon poin loyalti</span><span className="font-semibold">− {idr(loyaltyRedeemValue)}</span></div>
              )}
              {taxRateBps > 0 && (
                <div className="flex justify-between"><span className="text-vyapara-secondary">PPN {taxRateBps / 100}%</span><span className="font-medium">+ {idr(taxAmount)}</span></div>
              )}
              <div className="flex justify-between pt-1 border-t border-vyapara-border"><span className="font-extrabold text-vyapara-navy">Total</span><span className="font-extrabold text-2xl text-vyapara-navy">{idr(total)}</span></div>
            </div>

            {/* customer picker + loyalty */}
            <div className="px-4 py-2 border-t border-vyapara-border relative">
              <label className="block text-[10px] uppercase tracking-wider font-semibold text-vyapara-secondary mb-1">Pelanggan (opsional)</label>
              {selectedCustomer ? (
                <div>
                  <div className="flex items-center gap-2 bg-vyapara-light-blue border border-vyapara-navy/20 rounded-lg px-3 py-1.5">
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-bold text-vyapara-navy truncate">{selectedCustomer.name}</p>
                      <p className="text-[10px] text-vyapara-secondary">{selectedCustomer.code ?? ''} • Piutang {Math.round(selectedCustomer.balance ?? 0).toLocaleString('id-ID')} • Poin {selectedCustomer.loyaltyPoints ?? 0}</p>
                    </div>
                    <button onClick={() => { setSelectedCustomer(null); setUseLoyalty(false); }} className="text-[10px] font-bold text-vyapara-red border border-vyapara-red/30 rounded px-2 py-1 hover:bg-red-50">Hapus</button>
                  </div>
                  {customerSaving ? (
                    <p className="mt-1 text-[10px] text-vyapara-blue">Menyimpan pelanggan…</p>
                  ) : customerSaveMessage ? (
                    <p className={`mt-1 text-[10px] ${customerSaveError ? 'text-red-700' : 'text-emerald-700'}`}>{customerSaveMessage}</p>
                  ) : null}
                </div>
              ) : (
                <div className="relative">
                  <input
                    type="text"
                    value={customerQuery}
                    onChange={(e) => { setCustomerQuery(e.target.value); setCustomerSaveMessage(null); setCustomerSaveError(false); setCustomerMenuOpen(true); }}
                    onFocus={() => setCustomerMenuOpen(true)}
                    onBlur={() => { if (customerQuery.trim()) void saveCustomerName(customerQuery); }}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter' && customerQuery.trim()) {
                        event.preventDefault();
                        void saveCustomerName(customerQuery);
                      }
                    }}
                    placeholder="Ketik nama / kode / telepon…"
                    className="w-full px-3 py-1.5 text-xs border border-vyapara-border rounded-lg outline-none focus:ring-2 focus:ring-vyapara-blue"
                  />
                  {customerMenuOpen && filteredCustomers.length > 0 && (
                    <div className="absolute z-20 bg-white border border-vyapara-border rounded-lg shadow-lg mt-1 max-h-52 overflow-y-auto w-full">
                      {filteredCustomers.map((c) => (
                        <button key={c.id} onMouseDown={(event) => event.preventDefault()} onClick={() => { setSelectedCustomer(c); setCustomerQuery(''); setCustomerMenuOpen(false); setCustomerSaveMessage(`${c.name} dipilih dari daftar pelanggan.`); }} className="w-full text-left px-3 py-2 text-xs hover:bg-vyapara-surface border-b border-vyapara-border last:border-0">
                          <span className="font-semibold">{c.name}</span>
                          <span className="text-vyapara-secondary ml-2">{c.code ?? ''}{c.phone ? ` • ${c.phone}` : ''}</span>
                        </button>
                      ))}
                    </div>
                  )}
                  {customerSaving ? (
                    <p className="mt-1 text-[10px] text-vyapara-blue">Menyimpan pelanggan…</p>
                  ) : customerSaveMessage ? (
                    <p className={`mt-1 text-[10px] ${customerSaveError ? 'text-red-700' : 'text-emerald-700'}`}>{customerSaveMessage}</p>
                  ) : (
                    <p className="mt-1 text-[10px] text-vyapara-secondary">Nama baru tersimpan otomatis saat Anda selesai mengetik.</p>
                  )}
                </div>
              )}
              {selectedCustomer && loyaltyPoints > 0 && (
                <label className="mt-1.5 flex items-center gap-2 text-[10px] font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded px-2 py-1 cursor-pointer">
                  <input type="checkbox" checked={useLoyalty} onChange={(e) => setUseLoyalty(e.target.checked)} className="w-3.5 h-3.5 accent-emerald-600" />
                  Pakai {loyaltyPoints} poin (− {loyaltyPoints * loyaltyRedeemAmount}) &nbsp;|&nbsp; 1 poin = Rp {loyaltyRedeemAmount.toLocaleString('id-ID')} • earn 1 poin / Rp {loyaltyEarnAmount.toLocaleString('id-ID')}
                </label>
              )}
            </div>

            {/* payment */}
            <div className="px-4 py-3 border-t border-vyapara-border">
              <label className="block text-[10px] uppercase tracking-wider font-semibold text-vyapara-secondary mb-1.5">Metode Pembayaran</label>
              <div className="flex gap-2 flex-wrap mb-2">
                {PAYMENT_METHODS.filter((pm) => pm.value !== 'credit' || selectedCustomer).map((pm) => (
                  <button
                    key={pm.value}
                    onClick={() => setPaymentMethod(pm.value)}
                    className={`px-3 py-1.5 rounded-lg text-[11px] font-semibold border transition-all ${paymentMethod === pm.value ? 'bg-vyapara-navy text-white border-vyapara-navy shadow' : 'bg-vyapara-surface text-vyapara-text border-vyapara-border hover:border-vyapara-blue'}`}
                  >
                    {pm.label}
                  </button>
                ))}
              </div>
              {paymentMethod === 'cash' && (
                <div className="flex items-center gap-3">
                  <label className="text-[10px] uppercase tracking-wider font-semibold text-vyapara-secondary whitespace-nowrap">Jumlah Bayar</label>
                  <input
                    type="number"
                    value={paymentAmount}
                    onChange={(e) => setPaymentAmount(e.target.value)}
                    aria-label="Jumlah bayar"
                    placeholder="0"
                    className="w-full px-3 py-2 border border-vyapara-border rounded-lg outline-none focus:ring-2 focus:ring-vyapara-blue text-sm"
                  />
                </div>
              )}
              <p className="mt-1 text-[11px] text-vyapara-secondary">Kembalian: <span className="font-semibold text-vyapara-text">{idr(change)}</span></p>
            </div>

            {/* pay button */}
            <div className="p-4 border-t border-vyapara-border bg-vyapara-surface/60">
              <button
                onClick={openCheckoutReview}
                disabled={loading || cart.length === 0 || (paymentMethod === 'cash' && paid < total)}
                className="w-full py-3 rounded-xl bg-gradient-to-r from-[#0D47A1] to-[#1976D2] text-white font-bold text-sm tracking-wide shadow-lg hover:shadow-xl hover:brightness-110 transition disabled:opacity-50 flex items-center justify-center gap-2"
              >
                {loading ? 'Memproses…' : (
                  <>
                    Periksa Pesanan &amp; Bayar (F10)
                    <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="6" width="18" height="12" rx="2" /><path d="M3 10h18M7 15h2" /></svg>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      </div>

      {checkoutReviewOpen && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="checkout-review-heading"
            className="flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
          >
            <header className="border-b border-vyapara-border px-5 py-4">
              <p className="text-[10px] font-semibold uppercase tracking-widest text-vyapara-secondary">Langkah terakhir</p>
              <h2 id="checkout-review-heading" className="mt-1 text-xl font-extrabold text-vyapara-navy">Periksa Pesanan</h2>
              <p className="mt-1 text-sm text-vyapara-secondary">Pastikan item dan pembayaran sudah benar sebelum transaksi disimpan.</p>
            </header>
            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-5">
              {error && (
                <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>
              )}
              <div className="divide-y divide-vyapara-border rounded-xl border border-vyapara-border">
                {cart.map((item) => (
                  <div key={item.productId} className="flex items-start justify-between gap-4 px-3 py-2.5 text-sm">
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-vyapara-text">{item.productName}</p>
                      <p className="mt-0.5 text-xs text-vyapara-secondary">{item.quantity} × {idr(item.price)}</p>
                    </div>
                    <span className="shrink-0 font-semibold text-vyapara-text">{idr(item.subtotal)}</span>
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-3 rounded-xl bg-vyapara-surface p-3 text-sm">
                <div>
                  <p className="text-xs text-vyapara-secondary">Pelanggan</p>
                  <p className="mt-0.5 font-semibold text-vyapara-text">{selectedCustomer?.name || customerQuery.trim() || 'Pelanggan umum'}</p>
                </div>
                <div className="text-right">
                  <p className="text-xs text-vyapara-secondary">Pembayaran</p>
                  <p className="mt-0.5 font-semibold text-vyapara-text">{paymentMethodName(paymentMethod)}</p>
                </div>
              </div>
              <div className="space-y-1.5 border-t border-vyapara-border pt-3 text-sm">
                <div className="flex justify-between text-vyapara-secondary"><span>Subtotal</span><span>{idr(subtotal)}</span></div>
                {discountAmount > 0 && <div className="flex justify-between text-emerald-700"><span>Diskon</span><span>− {idr(discountAmount)}</span></div>}
                {taxAmount > 0 && <div className="flex justify-between text-vyapara-secondary"><span>PPN</span><span>+ {idr(taxAmount)}</span></div>}
                <div className="flex justify-between border-t border-vyapara-border pt-2 text-base font-extrabold text-vyapara-navy"><span>Total</span><span>{idr(total)}</span></div>
                {paymentMethod === 'cash' && (
                  <div className="flex justify-between text-xs text-vyapara-secondary"><span>Bayar · Kembalian</span><span>{idr(paid)} · {idr(change)}</span></div>
                )}
              </div>
              <div className="rounded-xl border border-vyapara-border bg-vyapara-surface p-3">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-bold uppercase tracking-wide text-vyapara-navy">Nilai Invoice &amp; Reseller</p>
                  {dualValue.mode && resellerCommission > 0 && (
                    <span className="rounded-full border border-vyapara-border bg-white px-2 py-0.5 text-[10px] font-semibold text-vyapara-secondary">
                      {dualValue.mode === 'COMMISSION_DEDUCTED' ? 'Komisi dipotong dari invoice' : 'Komisi ditambahkan ke invoice'}
                    </span>
                  )}
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <label className="rounded-lg border border-vyapara-border bg-white p-2 text-[11px] font-semibold text-vyapara-secondary">
                    <span className="flex items-center justify-between gap-2">
                      Nilai Invoice Perusahaan
                      {invoiceAmountManuallyEdited && invoiceAmount !== total && (
                        <button type="button" onClick={resetInvoiceToPos} className="text-[10px] font-semibold text-vyapara-blue hover:underline">= Total POS</button>
                      )}
                    </span>
                    <div className="mt-1 flex items-center rounded border border-vyapara-border bg-vyapara-surface px-2 focus-within:border-vyapara-blue">
                      <span className="text-xs font-bold text-vyapara-navy">Rp</span>
                      <input type="text" inputMode="numeric" aria-label="Nilai invoice perusahaan" value={invoiceAmountManuallyEdited ? invoiceAmountDraft : rupiahInputValue(total)} onChange={(event) => {
                        setInvoiceAmountManuallyEdited(true);
                        setInvoiceAmountDraft(rupiahInputValue(parseRupiahInput(event.target.value)));
                      }} className="w-full bg-transparent px-1 py-1.5 text-right text-sm font-bold text-vyapara-navy outline-none" />
                    </div>
                  </label>
                  <label className="rounded-lg border border-vyapara-border bg-white p-2 text-[11px] font-semibold text-vyapara-secondary">
                    Komisi Reseller (Selisih)
                    <div className={`mt-1 flex items-center rounded border bg-vyapara-surface px-2 focus-within:border-vyapara-blue ${resellerCommission > invoiceAmount ? 'border-red-400' : 'border-vyapara-border'}`}>
                      <span className="text-xs font-bold text-vyapara-navy">Rp</span>
                      <input type="text" inputMode="numeric" aria-label="Komisi reseller" value={resellerCommissionDraft} placeholder="0" onChange={(event) => setResellerCommissionDraft(rupiahInputValue(parseRupiahInput(event.target.value)))} className="w-full bg-transparent px-1 py-1.5 text-right text-sm font-bold text-red-700 outline-none" />
                    </div>
                  </label>
                  <label className="rounded-lg border border-vyapara-border bg-white p-2 text-[11px] font-semibold text-vyapara-secondary">
                    Nilai Bersih Toko
                    <div className="mt-1 flex items-center rounded border border-vyapara-border bg-vyapara-surface px-2 focus-within:border-vyapara-blue">
                      <span className="text-xs font-bold text-vyapara-navy">Rp</span>
                      <input type="text" inputMode="numeric" aria-label="Nilai bersih toko" value={rupiahInputValue(Math.max(0, invoiceNetAmount))} onChange={(event) => setNetStoreFromInput(event.target.value)} className="w-full bg-transparent px-1 py-1.5 text-right text-sm font-bold text-emerald-700 outline-none" />
                    </div>
                    <span className="mt-1 block text-[10px] font-normal text-vyapara-secondary">Isi untuk menghitung komisi otomatis</span>
                  </label>
                  <label className="rounded-lg border border-vyapara-border bg-white p-2 text-[11px] font-semibold text-vyapara-secondary">
                    Nama reseller
                    <input type="text" value={resellerName} onChange={(event) => setResellerName(event.target.value)} placeholder="Opsional" className="mt-1 w-full rounded border border-vyapara-border px-2 py-1.5 text-sm text-vyapara-text" />
                  </label>
                </div>
                <div className="mt-3 grid grid-cols-2 gap-2 text-center sm:grid-cols-4">
                  <div className="rounded-lg border border-vyapara-border bg-white px-2 py-2">
                    <p className="text-[9px] uppercase tracking-wide text-vyapara-secondary">Total POS</p>
                    <p className="mt-1 text-sm font-extrabold text-vyapara-navy">{idr(total)}</p>
                  </div>
                  <div className="rounded-lg border border-vyapara-border bg-white px-2 py-2">
                    <p className="text-[9px] uppercase tracking-wide text-vyapara-secondary">Nilai Invoice</p>
                    <p className="mt-1 text-sm font-extrabold text-vyapara-navy" data-testid="dv-invoice">{idr(invoiceAmount)}</p>
                  </div>
                  <div className="rounded-lg border border-red-100 bg-red-50 px-2 py-2">
                    <p className="text-[9px] uppercase tracking-wide text-red-700">Komisi</p>
                    <p className="mt-1 text-sm font-extrabold text-red-700" data-testid="dv-commission">− {idr(resellerCommission)}</p>
                  </div>
                  <div className={`rounded-lg border px-2 py-2 ${dualValueValid ? 'border-emerald-200 bg-emerald-50' : 'border-red-200 bg-red-50'}`}>
                    <p className={`text-[9px] uppercase tracking-wide ${dualValueValid ? 'text-emerald-700' : 'text-red-700'}`}>Nilai Bersih Toko</p>
                    <p className={`mt-1 text-sm font-extrabold ${dualValueValid ? 'text-emerald-700' : 'text-vyapara-red'}`} data-testid="dv-net">{idr(invoiceNetAmount)}</p>
                  </div>
                </div>
                {!dualValueValid && dualValueError && (
                  <p role="alert" className="mt-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">{dualValueError}</p>
                )}
              </div>
            </div>
            <footer className="grid grid-cols-1 gap-2 border-t border-vyapara-border bg-white p-4 sm:grid-cols-3">
              <button
                type="button"
                onClick={cancelDraftOrder}
                disabled={loading}
                className="rounded-lg border border-red-200 px-3 py-2.5 text-sm font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50"
              >
                Batalkan Pesanan
              </button>
              <button
                type="button"
                onClick={() => { setCheckoutReviewOpen(false); setError(null); }}
                disabled={loading}
                className="rounded-lg border border-vyapara-border px-3 py-2.5 text-sm font-semibold text-vyapara-secondary hover:bg-vyapara-surface disabled:opacity-50"
              >
                Kembali ke Keranjang
              </button>
              <button
                type="button"
                onClick={() => void handleCheckout()}
                disabled={loading || cart.length === 0 || (paymentMethod === 'cash' && paid < total) || !dualValueValid}
                className="rounded-lg bg-vyapara-navy px-3 py-2.5 text-sm font-semibold text-white hover:bg-vyapara-blue disabled:cursor-not-allowed disabled:opacity-50"
              >
                {loading ? 'Memproses…' : 'Konfirmasi & Bayar'}
              </button>
            </footer>
          </section>
        </div>
      )}

      {/* ==== Nota/Struk modal ==== */}
      {receipt && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-black/60 backdrop-blur-sm" onClick={() => setReceipt(null)} />
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md p-6 relative max-h-[92vh] overflow-y-auto">
            <div className="flex min-w-0 items-center gap-3 border-b border-vyapara-border pb-4 mb-4">
              <div className="grid h-12 w-12 shrink-0 place-items-center overflow-hidden rounded-xl border border-vyapara-border bg-white p-1">
                <img src={logoSrc(branding)} alt={`${branding.appName} logo`} className="max-h-full max-w-full object-contain" />
              </div>
              <div>
                <p className="truncate font-extrabold leading-tight" style={{ color: branding.primaryColor }}>{branding.appName}</p>
                <p className="text-[10px] uppercase tracking-[0.15em] text-vyapara-secondary">{branding.tagline || 'Nota / Struk'}</p>
              </div>
            </div>
            <div className="font-mono text-[12px] space-y-1 mb-4">
              <div className="flex justify-between"><span>No. :</span><span>{receipt.transactionNumber}</span></div>
              <div className="flex justify-between"><span>Kasir:</span><span>{user?.name}</span></div>
              <div className="flex justify-between"><span>Waktu:</span><span>{new Date(receipt.createdAt).toLocaleString('id-ID')}</span></div>
              {receipt.customerName && <div className="flex justify-between gap-3"><span>Kepada Yth:</span><span className="text-right">{receipt.customerName}</span></div>}
              <div className="flex justify-between"><span>Metode:</span><span>{paymentMethodName(paymentMethod)}</span></div>
              <div className="border-t border-vyapara-border my-2"></div>
              {receipt.items.map((item: any) => (
                <div key={item.id} className="flex justify-between gap-2 text-[11px]"><span>{item.productName} × {item.quantity}</span><span>{idr(item.subtotal)}</span></div>
              ))}
              <div className="border-t border-vyapara-border my-2"></div>
              <div className="flex justify-between font-extrabold text-[13px]"><span>TOTAL</span><span>{idr(receipt.totalAmount)}</span></div>
              <div className="flex justify-between text-vyapara-secondary text-[11px]"><span>Bayar</span><span>{idr(receipt.paymentAmount)}</span></div>
              <div className="flex justify-between text-vyapara-secondary text-[11px]"><span>Kembali</span><span>{idr(receipt.changeAmount)}</span></div>
            </div>
            {/* barcode-style number */}
            <div className="flex justify-center mb-1">
              <div className="tracking-[0.35em] text-[13px] font-bold text-vyapara-text select-none">{receipt.transactionNumber?.replace(/[^0-9]/g, '').padStart(12, '0') ?? '000000000000'}</div>
            </div>
            <p className="text-center text-[10px] text-vyapara-secondary mb-4">{branding.receiptFooter || 'Terima kasih telah berbelanja'}</p>
            <div className="grid grid-cols-2 gap-2 border-t border-vyapara-border pt-3 sm:grid-cols-3">
              <button onClick={printReceipt} className="min-h-16 rounded-lg border border-vyapara-border px-2 py-2 text-sm font-medium leading-tight text-vyapara-secondary hover:bg-vyapara-surface">Cetak Struk</button>
              <button onClick={printInvoice} disabled={invLoading} className="min-h-16 rounded-lg border border-emerald-600 px-2 py-2 text-sm font-medium leading-tight text-emerald-700 hover:bg-emerald-50 disabled:opacity-60">{invLoading ? 'Menyiapkan…' : 'Cetak Invoice'}</button>
              <button onClick={printDeliveryOrder} disabled={doLoading} className="min-h-16 rounded-lg border border-vyapara-blue px-2 py-2 text-sm font-medium leading-tight text-vyapara-blue hover:bg-vyapara-light-blue disabled:opacity-60">{doLoading ? 'Menyiapkan…' : 'Cetak DO'}</button>
              <button onClick={printDeliveryOrderDotMatrix} disabled={doDmLoading} className="min-h-16 rounded-lg border border-amber-600 px-2 py-2 text-sm font-medium leading-tight text-amber-800 hover:bg-amber-50 disabled:opacity-60">{doDmLoading ? 'Menyiapkan…' : 'Cetak DO Dot Matrix'}</button>
              <button onClick={() => setReceipt(null)} className="min-h-16 rounded-lg px-2 py-2 text-sm font-semibold leading-tight text-white transition-colors hover:bg-vyapara-blue" style={{ backgroundColor: branding.primaryColor }}>Selesai</button>
            </div>
          </div>
        </div>
      )}

      {printPreview && (
        <PrintPreviewDialog
          title={printPreview.title}
          html={printPreview.html}
          error={error}
          busy={previewPrinting}
          onClose={() => setPrintPreview(null)}
          onPrint={printPreviewDocument}
        />
      )}
    </div>
  );
};

export default POS;