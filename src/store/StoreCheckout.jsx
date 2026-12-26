
import React, { useEffect, useMemo, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  ArrowLeft,
  CheckCircle2,
  Copy,
  LoaderCircle,
  MapPin,
  ShieldCheck,
  ShoppingBag,
  Wallet,
  AlertCircle,
  Upload,
  FileText,
  Truck,
  Store,
  Package,
  Navigation,
  MapPinned,
  Building2,
  Home,
  Clock,
  CreditCard,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import { refreshStoredAffiliateReferral } from './affiliateTracking';
import StoreHeader from './StoreHeader';
import StoreFooter from './StoreFooter';
import './store.css';
import './store-paystack-checkout.css';

const CART_KEY = 'valuedam_store_cart';
const PAYSTACK_PENDING_KEY = 'valuedam_store_paystack_pending';

function readCart() {
  try {
    const saved = JSON.parse(localStorage.getItem(CART_KEY) || '[]');

    if (!Array.isArray(saved)) return [];

    return saved.filter(
      (item) =>
        item &&
        typeof item.product_id === 'string' &&
        Number.isInteger(Number(item.quantity)) &&
        Number(item.quantity) > 0
    );
  } catch {
    return [];
  }
}

function formatNaira(value) {
  return new Intl.NumberFormat('en-NG', {
    style: 'currency',
    currency: 'NGN',
    maximumFractionDigits: 2,
  }).format(Number(value) || 0);
}

export default function StoreCheckout() {
  const location = useLocation();
  const resumeOrderId = new URLSearchParams(location.search).get('resume');

  const [cart] = useState(readCart);

  const [settings, setSettings] = useState(null);
  const [settingsLoading, setSettingsLoading] = useState(true);
  const [selectedPaymentMethod, setSelectedPaymentMethod] = useState('');

  const [deliveryZones, setDeliveryZones] = useState([]);
  const [pickupLocations, setPickupLocations] = useState([]);
  const [deliveryRates, setDeliveryRates] = useState([]);
  const [dispatchLocation, setDispatchLocation] = useState(null);

  const [fulfilmentLoading, setFulfilmentLoading] = useState(true);
  const [fulfilmentError, setFulfilmentError] = useState('');
  const [deliveryRatesError, setDeliveryRatesError] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [order, setOrder] = useState(null);
  const [copied, setCopied] = useState('');

  const [proofFile, setProofFile] = useState(null);
  const [proofNote, setProofNote] = useState('');
  const [proofSubmitting, setProofSubmitting] = useState(false);
  const [proofError, setProofError] = useState('');
  const [proofSubmitted, setProofSubmitted] = useState(false);
  const [proofTokenLoading, setProofTokenLoading] = useState(false);

  const [paystackSubmitting, setPaystackSubmitting] = useState(false);
  const [paystackChecking, setPaystackChecking] = useState(false);
  const [paystackError, setPaystackError] = useState('');
  const [paystackMessage, setPaystackMessage] = useState('');

  const [form, setForm] = useState({
    customer_name: '',
    customer_phone: '',
    customer_email: '',
    delivery_method: 'delivery',

    delivery_address: '',
    delivery_zone_id: '',
    delivery_lga: '',
    delivery_city: '',
    delivery_street: '',
    delivery_directions: '',

    pickup_location_id: '',
    customer_notes: '',
  });

  const [customerUser, setCustomerUser] = useState(null);
  const [customerSessionReady, setCustomerSessionReady] = useState(false);
  const [resumeLoading, setResumeLoading] = useState(Boolean(resumeOrderId));
  const [resumeError, setResumeError] = useState('');

  // VALUEDAM STORE CHECKOUT CUSTOMER PREFILL START
  useEffect(() => {
    if (!supabase) {
      setCustomerSessionReady(true);
      return;
    }

    let active = true;

    async function applyCustomerSession(session) {
      const user = session?.user || null;

      if (!active) return;

      setCustomerUser(user);
      setCustomerSessionReady(true);

      if (!user) return;

      let profile = null;

      const { data, error: profileError } = await supabase
        .from('store_customer_profiles')
        .select('full_name, phone')
        .eq('user_id', user.id)
        .maybeSingle();

      if (profileError) {
        console.warn('Could not load store customer profile:', profileError);
      } else {
        profile = data;
      }

      if (!active) return;

      setForm((current) => ({
        ...current,
        customer_name:
          current.customer_name ||
          profile?.full_name ||
          user.user_metadata?.full_name ||
          '',
        customer_phone:
          current.customer_phone ||
          profile?.phone ||
          user.user_metadata?.phone ||
          '',
        customer_email: current.customer_email || user.email || '',
      }));
    }

    supabase.auth.getSession().then(({ data, error: sessionError }) => {
      if (sessionError) {
        console.warn('Could not read checkout customer session:', sessionError);
        setCustomerSessionReady(true);
        return;
      }

      void applyCustomerSession(data.session);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      void applyCustomerSession(session);
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);
  // VALUEDAM STORE CHECKOUT CUSTOMER PREFILL END

  // Resume an existing unpaid order.
  useEffect(() => {
    let active = true;

    async function loadExistingOrder() {
      if (!resumeOrderId) {
        setResumeLoading(false);
        setResumeError('');
        return;
      }

      if (!customerSessionReady) return;

      if (!customerUser?.id) {
        setResumeError(
          'Please log in to the same customer account that placed this order, then try again.'
        );
        setResumeLoading(false);
        return;
      }

      setResumeLoading(true);
      setResumeError('');

      try {
        const { data, error: orderError } = await supabase
          .from('store_orders')
          .select(`
            id,
            order_number,
            payment_method,
            customer_name,
            customer_phone,
            customer_email,
            delivery_address,
            delivery_city,
            delivery_state,
            customer_notes,
            subtotal,
            delivery_fee,
            total,
            order_status,
            payment_status,
            payment_reference,
            delivery_method,
            pickup_location,
            dispatch_location_name,
            dispatch_location_state,
            dispatch_location_city,
            created_at,
            updated_at
          `)
          .eq('id', resumeOrderId)
          .eq('customer_user_id', customerUser.id)
          .maybeSingle();

        if (orderError) throw orderError;

        if (!data) {
          throw new Error(
            'This order could not be found in your account. Return to My Account and select one of your own orders.'
          );
        }

        if (!active) return;

        setOrder({
          ...data,
          payment_proof_upload_token: null,
        });

        if (String(data.payment_status || '').toLowerCase() === 'paid') {
          setPaystackMessage('This order has already been paid.');
        }
      } catch (err) {
        console.error('Could not resume Valuedam order payment:', err);

        if (active) {
          setResumeError(
            err?.message ||
              'We could not load this order. Please return to My Account and try again.'
          );
        }
      } finally {
        if (active) setResumeLoading(false);
      }
    }

    void loadExistingOrder();

    return () => {
      active = false;
    };
  }, [resumeOrderId, customerSessionReady, customerUser?.id]);

  const paystackCardAvailable = Boolean(
    settings?.paystack_enabled && settings?.paystack_card_enabled
  );

  const paystackBankTransferAvailable = Boolean(
    settings?.paystack_enabled &&
      settings?.paystack_bank_transfer_enabled
  );

  const manualBankAvailable = Boolean(
    settings?.bank_transfer_enabled &&
      settings?.bank_name &&
      settings?.bank_account_name &&
      settings?.bank_account_number
  );

  const hasAvailablePaymentMethod = Boolean(
    paystackCardAvailable ||
      paystackBankTransferAvailable ||
      manualBankAvailable
  );

  // Keep the selected method valid when payment settings load or change.
  // This applies to new checkout orders only.
  useEffect(() => {
    if (!settings || resumeOrderId) return;

    const availableMethods = [
      ...(paystackCardAvailable ? ['paystack_card'] : []),
      ...(paystackBankTransferAvailable ? ['paystack_bank_transfer'] : []),
      ...(manualBankAvailable ? ['manual_bank_transfer'] : []),
    ];

    setSelectedPaymentMethod((current) =>
      availableMethods.includes(current)
        ? current
        : availableMethods[0] || ''
    );
  }, [
    settings,
    resumeOrderId,
    paystackCardAvailable,
    paystackBankTransferAvailable,
    manualBankAvailable,
  ]);

  // Restore the original payment method when resuming an existing order.
  // If the saved method is no longer available, use another available method.
  useEffect(() => {
    if (!resumeOrderId || !settings || !order) return;

    const availableMethods = [
      ...(paystackCardAvailable ? ['paystack_card'] : []),
      ...(paystackBankTransferAvailable
        ? ['paystack_bank_transfer']
        : []),
      ...(manualBankAvailable ? ['manual_bank_transfer'] : []),
    ];

    setSelectedPaymentMethod((current) => {
      const originalMethod = order.payment_method;

      if (
        originalMethod &&
        availableMethods.includes(originalMethod)
      ) {
        return originalMethod;
      }

      return availableMethods.includes(current)
        ? current
        : availableMethods[0] || '';
    });
  }, [
    resumeOrderId,
    settings,
    order?.payment_method,
    paystackCardAvailable,
    paystackBankTransferAvailable,
    manualBankAvailable,
  ]);

  const selectedZone = useMemo(
    () =>
      deliveryZones.find(
        (zone) => zone.id === form.delivery_zone_id
      ) || null,
    [deliveryZones, form.delivery_zone_id]
  );

  const selectedPickupLocation = useMemo(
    () =>
      pickupLocations.find(
        (location) => location.id === form.pickup_location_id
      ) || null,
    [pickupLocations, form.pickup_location_id]
  );

  const selectedRate = useMemo(
    () =>
      deliveryRates.find(
        (rate) => rate.delivery_zone_id === form.delivery_zone_id
      ) || null,
    [deliveryRates, form.delivery_zone_id]
  );

  const estimatedSubtotal = useMemo(
    () =>
      cart.reduce(
        (sum, item) =>
          sum + (Number(item.price) || 0) * Number(item.quantity),
        0
      ),
    [cart]
  );

  const estimatedDeliveryFee =
    form.delivery_method === 'pickup'
      ? 0
      : selectedRate
        ? Number(selectedRate.delivery_fee)
        : null;

  const estimatedTotal =
    estimatedDeliveryFee === null
      ? null
      : estimatedSubtotal + estimatedDeliveryFee;

  const completeDeliveryAddress = useMemo(() => {
    if (form.delivery_method !== 'delivery') return '';

    return [
      form.delivery_street.trim(),
      form.delivery_lga.trim(),
      form.delivery_city.trim(),
      selectedZone?.state || '',
      form.delivery_directions.trim()
        ? `Directions / Landmark: ${form.delivery_directions.trim()}`
        : '',
    ]
      .filter(Boolean)
      .join(', ');
  }, [
    form.delivery_method,
    form.delivery_street,
    form.delivery_lga,
    form.delivery_city,
    form.delivery_directions,
    selectedZone,
  ]);

  useEffect(() => {
    let active = true;

    async function loadCheckoutData() {
      setSettingsLoading(true);
      setFulfilmentLoading(true);
      setFulfilmentError('');
      setDeliveryRatesError('');

      try {
        if (!supabase) {
          throw new Error('Store connection is not configured.');
        }

        const { data: paymentData, error: settingsError } =
          await supabase.rpc('store_public_payment_settings');

        if (settingsError) throw settingsError;

        const paymentRow = Array.isArray(paymentData)
          ? paymentData[0]
          : paymentData;

        const normalizedSettings = paymentRow
          ? {
              ...paymentRow,
              bank_transfer_enabled:
                paymentRow.bank_transfer_enabled === true ||
                paymentRow.bank_transfer_enabled === 'true',
              paystack_enabled:
                paymentRow.paystack_enabled === true ||
                paymentRow.paystack_enabled === 'true',
              paystack_card_enabled:
                paymentRow.paystack_card_enabled === true ||
                paymentRow.paystack_card_enabled === 'true',
              paystack_bank_transfer_enabled:
                paymentRow.paystack_bank_transfer_enabled === true ||
                paymentRow.paystack_bank_transfer_enabled === 'true',
            }
          : null;

        if (active) setSettings(normalizedSettings);

        if (resumeOrderId) {
          if (active) {
            setDeliveryZones([]);
            setPickupLocations([]);
            setDeliveryRates([]);
            setDispatchLocation(null);
            setFulfilmentError('');
          }
          return;
        }

        const [zonesResult, pickupResult] = await Promise.all([
          supabase
            .from('store_delivery_zones')
            .select('id, zone_name, state, city, estimated_delivery_days')
            .eq('active', true)
            .order('state', { ascending: true }),

          supabase
            .from('store_pickup_locations')
            .select(
              'id, location_name, address, city, state, instructions'
            )
            .eq('active', true)
            .order('location_name', { ascending: true }),
        ]);

        if (zonesResult.error) throw zonesResult.error;
        if (pickupResult.error) throw pickupResult.error;

        if (active) {
          setDeliveryZones(zonesResult.data || []);
          setPickupLocations(pickupResult.data || []);
        }

        if (!cart.length) {
          if (active) {
            setFulfilmentError('');
            setDeliveryRates([]);
            setDispatchLocation(null);
          }
          return;
        }

        const productIds = [
          ...new Set(cart.map((item) => item.product_id)),
        ];

        const { data: products, error: productsError } = await supabase
          .from('store_products')
          .select('id, seller_id, dispatch_location_id, status')
          .in('id', productIds);

        if (productsError) throw productsError;

        const { data: affiliateProducts, error: affiliateProductsError } =
          await supabase
            .from('store_product_affiliate_details')
            .select('product_id')
            .in('product_id', productIds);

        if (affiliateProductsError) throw affiliateProductsError;

        if ((affiliateProducts || []).length > 0) {
          throw new Error(
            'Affiliate products must be purchased on the partner website. Please return to your cart; affiliate products cannot be included in a Valuedam checkout.'
          );
        }

        if (!products || products.length !== productIds.length) {
          throw new Error(
            'One or more products in your cart are no longer available. Please return to your cart and refresh it.'
          );
        }

        const unavailableProduct = products.find(
          (product) => product.status !== 'active'
        );

        if (unavailableProduct) {
          throw new Error(
            'A product in your cart is currently unavailable. Please remove it from your cart and try again.'
          );
        }

        const sellerIds = [
          ...new Set(
            products
              .map((product) => product.seller_id)
              .filter(Boolean)
          ),
        ];

        let sellers = [];

        if (sellerIds.length) {
          const { data: sellerData, error: sellerError } = await supabase
            .from('store_sellers')
            .select('id, dispatch_location_id')
            .in('id', sellerIds);

          if (sellerError) throw sellerError;

          sellers = sellerData || [];
        }

        const sellerMap = new Map(
          sellers.map((seller) => [seller.id, seller])
        );

        const effectiveOrigins = products.map((product) => {
          const seller = sellerMap.get(product.seller_id);

          return (
            product.dispatch_location_id ||
            seller?.dispatch_location_id ||
            null
          );
        });

        if (effectiveOrigins.some((id) => !id)) {
          throw new Error(
            'A product in your cart does not have a dispatch location assigned. Please contact the store.'
          );
        }

        const uniqueOrigins = [...new Set(effectiveOrigins)];

        if (uniqueOrigins.length > 1) {
          throw new Error(
            'Your cart contains products from different dispatch locations. Please place separate orders for products from each dispatch location.'
          );
        }

        const originId = uniqueOrigins[0];

        const { data: dispatchRows, error: dispatchError } =
          await supabase
            .from('store_dispatch_locations')
            .select('id, location_name, state, city, active')
            .eq('id', originId)
            .eq('active', true)
            .limit(1);

        if (dispatchError) throw dispatchError;

        const origin = dispatchRows?.[0];

        if (!origin) {
          throw new Error(
            'The dispatch location assigned to your products is unavailable. Please contact the store.'
          );
        }

        if (active) setDispatchLocation(origin);

        const { data: rates, error: ratesError } = await supabase
          .from('store_delivery_rates')
          .select(
            'id, dispatch_location_id, delivery_zone_id, delivery_fee, estimated_delivery_days'
          )
          .eq('dispatch_location_id', originId)
          .eq('active', true)
          .eq('is_configured', true);

        if (active) {
          if (ratesError) {
            console.error('Delivery rate loading error:', ratesError);
            setDeliveryRates([]);
            setDeliveryRatesError(
              'Delivery rates could not be verified right now. You can still choose pickup, or try delivery again later.'
            );
          } else {
            setDeliveryRates(rates || []);
            setDeliveryRatesError('');
          }

          setFulfilmentError('');
        }
      } catch (err) {
        console.error('Checkout data loading error:', err);

        if (active) {
          setDeliveryZones([]);
          setPickupLocations([]);
          setDeliveryRates([]);
          setDispatchLocation(null);

          setFulfilmentError(
            err?.message ||
              'We could not load delivery and pickup information. Please refresh the page or contact the store.'
          );
        }
      } finally {
        if (active) {
          setSettingsLoading(false);
          setFulfilmentLoading(false);
        }
      }
    }

    loadCheckoutData();

    return () => {
      active = false;
    };
  }, [cart, resumeOrderId]);

  function updateField(event) {
    const { name, value } = event.target;

    setForm((current) => ({
      ...current,
      [name]: value,
    }));

    setError('');
  }

  function changeDeliveryMethod(method) {
    setForm((current) => ({
      ...current,
      delivery_method: method,
      delivery_zone_id: '',
      delivery_lga: '',
      delivery_city: '',
      delivery_street: '',
      delivery_directions: '',
      delivery_address: '',
      pickup_location_id: '',
    }));

    setError('');
  }

  async function copyText(value, label) {
    if (!value) {
      setError('There is no payment information available to copy.');
      return;
    }

    try {
      await navigator.clipboard.writeText(String(value));
      setCopied(label);
      setError('');
    } catch {
      setError(
        'Copying failed. Please select and copy the payment details manually.'
      );
    }
  }

  async function handleProofSubmit(event) {
    event.preventDefault();
    setProofError('');

    if (!order?.payment_proof_upload_token) {
      setProofError(
        'A receipt-upload authorization is not available for this order. Please contact the store and provide your order reference.'
      );
      return;
    }

    if (!proofFile) {
      setProofError('Please choose your bank-transfer receipt first.');
      return;
    }

    const allowedTypes = [
      'image/jpeg',
      'image/png',
      'image/webp',
      'application/pdf',
    ];

    if (!allowedTypes.includes(proofFile.type)) {
      setProofError('Please upload a JPEG, PNG, WebP, or PDF receipt.');
      return;
    }

    if (proofFile.size < 1 || proofFile.size > 5 * 1024 * 1024) {
      setProofError('The receipt file must be no larger than 5 MB.');
      return;
    }

    setProofSubmitting(true);

    try {
      const uploadForm = new FormData();
      uploadForm.append('token', order.payment_proof_upload_token);
      uploadForm.append('file', proofFile);
      uploadForm.append('customer_note', proofNote.trim());

      const { data, error: uploadError } = await supabase.functions.invoke(
        'store-payment-proof-upload',
        { body: uploadForm }
      );

      if (uploadError) {
        let message = uploadError.message || 'Receipt upload failed.';

        try {
          const response = uploadError.context;

          if (response && typeof response.json === 'function') {
            const body = await response.json();

            if (body?.error) message = body.error;
          }
        } catch {
          // Keep the original upload error.
        }

        throw new Error(message);
      }

      if (!data?.success) {
        throw new Error(data?.error || 'The receipt could not be submitted.');
      }

      setProofSubmitted(true);
      setProofFile(null);
      setProofNote('');
      setProofError('');
    } catch (err) {
      console.error('Store payment receipt upload failed:', err);

      setProofError(
        err?.message ||
          'We could not submit your receipt. Please try again or contact the store.'
      );
    } finally {
      setProofSubmitting(false);
    }
  }

  // Prepare secure receipt-upload authorization for an existing order.
  async function handlePrepareExistingOrderProofUpload() {
    setProofError('');
    setError('');

    if (!customerUser?.id) {
      setProofError(
        'Please log in to the customer account that placed this order.'
      );
      return;
    }

    if (!order?.id) {
      setProofError(
        'The existing order could not be identified. Please return to My Account and try again.'
      );
      return;
    }

    if (selectedPaymentMethod !== 'manual_bank_transfer') {
      setProofError('Please select Manual Bank Transfer first.');
      return;
    }

    if (orderIsCancelled || orderIsPaid) {
      setProofError(
        'This order is not eligible for receipt submission.'
      );
      return;
    }

    setProofTokenLoading(true);

    try {
      const { data, error: tokenError } = await supabase.rpc(
        'store_issue_existing_order_proof_token',
        {
          p_order_id: order.id,
        }
      );

      if (tokenError) throw tokenError;

      if (!data?.success || !data?.payment_proof_upload_token) {
        throw new Error(
          'We could not prepare receipt upload for this order. Please try again.'
        );
      }

      setOrder((current) => ({
        ...current,
        payment_method: 'manual_bank_transfer',
        payment_proof_upload_token: data.payment_proof_upload_token,
      }));

      setProofFile(null);
      setProofNote('');
      setProofSubmitted(false);
      setProofError('');
    } catch (err) {
      console.error(
        'Could not prepare existing order receipt upload:',
        err
      );

      setProofError(
        err?.message ||
          'We could not prepare receipt upload. Please try again or contact the store.'
      );
    } finally {
      setProofTokenLoading(false);
    }
  }

  // BEGIN PAYSTACK CHECKOUT INTEGRATION

  async function getFunctionErrorMessage(functionError, fallback) {
    let message = functionError?.message || fallback;

    try {
      const response = functionError?.context;
      if (response && typeof response.json === 'function') {
        const body = await response.json();
        if (body?.error) message = body.error;
      }
    } catch {
      // Keep the original function error.
    }

    return message;
  }

  async function verifyPaystackPayment(reference, paymentToken) {
    const { data, error: verifyError } = await supabase.functions.invoke(
      'store-paystack-verify',
      {
        body: {
          reference,
          payment_token: paymentToken,
        },
      }
    );

    if (verifyError) {
      throw new Error(
        await getFunctionErrorMessage(
          verifyError,
          'We could not verify the Paystack payment.'
        )
      );
    }

    if (!data?.success) {
      throw new Error(
        data?.error ||
          'Paystack has not confirmed this payment. Please do not pay again yet.'
      );
    }

    return data;
  }

  // Paystack is initiated only after the customer selects it at checkout.
  async function handlePaystackPayment(channel, orderToPay = order) {
    setPaystackError('');
    setPaystackMessage('');

    const orderId =
      orderToPay?.id ||
      orderToPay?.order_id ||
      orderToPay?.order?.id ||
      null;

    if (!orderId) {
      setPaystackError(
        'Your order was created, but the database order ID was not returned by the order service. Do not place another order or make another payment. Please contact the store with your order reference.'
      );
      return;
    }

    if (!settings?.paystack_enabled) {
      setPaystackError('Paystack payments are currently unavailable.');
      return;
    }

    if (
      !String(
        orderToPay.customer_email || form.customer_email || ''
      ).trim()
    ) {
      setPaystackError(
        'Please enter your email address in the contact information before using Paystack.'
      );
      return;
    }

    if (channel === 'card' && !settings.paystack_card_enabled) {
      setPaystackError('Paystack card payments are currently disabled.');
      return;
    }

    if (
      channel === 'bank_transfer' &&
      !settings.paystack_bank_transfer_enabled
    ) {
      setPaystackError('Paystack bank transfer is currently disabled.');
      return;
    }

    if (
      String(orderToPay.payment_status || 'unpaid').toLowerCase() === 'paid'
    ) {
      setPaystackMessage('This order is already marked as paid.');
      return;
    }

    if (
      String(orderToPay.order_status || '').toLowerCase() === 'cancelled'
    ) {
      setPaystackError(
        'This order has been cancelled and cannot be paid.'
      );
      return;
    }

    setPaystackSubmitting(true);

    try {
      const { data, error: initializeError } = await supabase.functions.invoke(
        'store-paystack-initialize',
        {
          body: {
            order_id: orderId,
            upload_token: orderToPay.payment_proof_upload_token || '',
            channel,
          },
        }
      );

      if (initializeError) {
        throw new Error(
          await getFunctionErrorMessage(
            initializeError,
            'We could not prepare your Paystack payment.'
          )
        );
      }

      if (!data?.success || !data?.reference || !data?.payment_token) {
        throw new Error(
          data?.error ||
            'Paystack did not return a valid payment authorization.'
        );
      }

      if (data.requires_verification === true) {
        setPaystackChecking(true);
        setPaystackMessage(
          'A previous successful payment was found. Verifying it securely...'
        );

        const verified = await verifyPaystackPayment(
          data.reference,
          data.payment_token
        );

        setOrder((current) => ({
          ...(current || orderToPay),
          payment_status: 'paid',
          payment_reference: data.reference,
        }));

        setPaystackMessage(
          verified.message ||
            'Payment confirmed. Your order is now marked as paid.'
        );
        return;
      }

      if (!data.authorization_url) {
        throw new Error('Paystack did not provide a checkout link.');
      }

      const callbackOrder = {
        id: orderId,
        order_id: orderId,
        order_number: orderToPay.order_number,
        total: orderToPay.total,
        delivery_method: orderToPay.delivery_method,
        payment_method: orderToPay.payment_method,
        dispatch_location_name: orderToPay.dispatch_location_name,
        pickup_location: orderToPay.pickup_location,
        delivery_zone_name: orderToPay.delivery_zone_name,
        delivery_address: orderToPay.delivery_address,
        estimated_delivery_days: orderToPay.estimated_delivery_days,
        delivery_fee: orderToPay.delivery_fee,
      };

      sessionStorage.setItem(
        PAYSTACK_PENDING_KEY,
        JSON.stringify({
          reference: data.reference,
          payment_token: data.payment_token,
          order: callbackOrder,
          created_at: new Date().toISOString(),
        })
      );

      window.location.assign(data.authorization_url);
    } catch (err) {
      console.error('Paystack checkout initialization failed:', err);

      setPaystackError(
        err?.message ||
          'We could not start your Paystack payment. Please contact the store before trying another payment.'
      );
    } finally {
      setPaystackSubmitting(false);
      setPaystackChecking(false);
    }
  }

  // Paystack returns to this same checkout route with ?payment=paystack.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('payment') !== 'paystack') return;

    let pending = null;

    try {
      const saved = sessionStorage.getItem(PAYSTACK_PENDING_KEY);
      pending = saved ? JSON.parse(saved) : null;
    } catch {
      pending = null;
    }

    const returnedReference =
      params.get('reference') || params.get('trxref');

    if (
      !pending?.reference ||
      !pending?.payment_token ||
      !pending?.order ||
      (returnedReference && returnedReference !== pending.reference)
    ) {
      setPaystackError(
        'We could not match this Paystack return to a saved checkout session. Do not make another payment; contact the store with your order reference.'
      );

      window.history.replaceState(
        {},
        document.title,
        window.location.pathname
      );
      return;
    }

    let active = true;

    setOrder({
      ...pending.order,
      payment_status: 'pending',
    });

    setPaystackChecking(true);
    setPaystackError('');
    setPaystackMessage(
      'Payment returned from Paystack. Verifying the transaction...'
    );

    async function confirmReturnedPayment() {
      try {
        const verified = await verifyPaystackPayment(
          pending.reference,
          pending.payment_token
        );

        if (!active) return;

        setOrder((current) => ({
          ...pending.order,
          ...current,
          payment_status: 'paid',
          payment_reference: pending.reference,
        }));

        setPaystackMessage(
          verified.message ||
            'Payment confirmed. Your order is now marked as paid.'
        );

        sessionStorage.removeItem(PAYSTACK_PENDING_KEY);
      } catch (err) {
        if (!active) return;

        console.error('Paystack return verification failed:', err);

        setPaystackError(
          err?.message ||
            'We could not confirm this payment yet. Do not pay again. Please contact the store for assistance.'
        );
      } finally {
        if (active) setPaystackChecking(false);

        window.history.replaceState(
          {},
          document.title,
          window.location.pathname
        );
      }
    }

    void confirmReturnedPayment();

    return () => {
      active = false;
    };
  }, []);
  // END PAYSTACK CHECKOUT INTEGRATION

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');
    setPaystackError('');

    if (resumeOrderId) {
      setError(
        'This page is for completing payment on an existing order. It cannot create another order.'
      );
      return;
    }

    if (!cart.length) {
      setError('Your cart is empty. Add products before checking out.');
      return;
    }

    if (settingsLoading || fulfilmentLoading) {
      setError(
        'Checkout information is still loading. Please try again shortly.'
      );
      return;
    }

    if (!settings) {
      setError('Payment settings are unavailable. Please try again later.');
      return;
    }

    if (fulfilmentError) {
      setError(fulfilmentError);
      return;
    }

    if (!dispatchLocation) {
      setError(
        'The dispatch location could not be verified. Please contact the store.'
      );
      return;
    }

    if (!hasAvailablePaymentMethod) {
      setError(
        'No payment method is currently available. Please contact the store before placing your order.'
      );
      return;
    }

    if (
      selectedPaymentMethod === 'paystack_card' &&
      !paystackCardAvailable
    ) {
      setError('Paystack card payment is currently unavailable.');
      return;
    }

    if (
      selectedPaymentMethod === 'paystack_bank_transfer' &&
      !paystackBankTransferAvailable
    ) {
      setError('Paystack bank transfer is currently unavailable.');
      return;
    }

    if (
      selectedPaymentMethod === 'manual_bank_transfer' &&
      !manualBankAvailable
    ) {
      setError(
        'Manual bank transfer is unavailable or the store bank details are incomplete. Please select another payment method.'
      );
      return;
    }

    if (!selectedPaymentMethod) {
      setError('Please select a payment method before placing your order.');
      return;
    }

    if (
      selectedPaymentMethod.startsWith('paystack_') &&
      !form.customer_email.trim()
    ) {
      setError(
        'Please enter your email address before choosing a Paystack payment method.'
      );
      return;
    }

    if (form.delivery_method === 'delivery') {
      if (!form.delivery_zone_id || !selectedZone) {
        setError('Please select your delivery state.');
        return;
      }

      if (!form.delivery_lga.trim()) {
        setError('Please enter your Local Government Area (LGA).');
        return;
      }

      if (!form.delivery_city.trim()) {
        setError('Please enter your city or town.');
        return;
      }

      if (!form.delivery_street.trim()) {
        setError('Please enter your street and house address.');
        return;
      }

      if (deliveryRatesError) {
        setError(deliveryRatesError);
        return;
      }

      if (!selectedRate) {
        setError(
          `Delivery pricing from ${dispatchLocation.location_name} to ${selectedZone.state} has not been configured yet. Please contact the store or choose pickup.`
        );
        return;
      }
    } else if (form.delivery_method === 'pickup') {
      if (!form.pickup_location_id || !selectedPickupLocation) {
        setError('Please select an approved pickup location.');
        return;
      }
    } else {
      setError('Please select a valid fulfilment method.');
      return;
    }

    setSubmitting(true);

    try {
      const payload = cart.map((item) => ({
        product_id: item.product_id,
        quantity: Number(item.quantity),
      }));

      const checkoutProductIds = [
        ...new Set(payload.map((item) => item.product_id)),
      ];

      const {
        data: affiliateProducts,
        error: affiliateProductsError,
      } = await supabase
        .from('store_product_affiliate_details')
        .select('product_id')
        .in('product_id', checkoutProductIds);

      if (affiliateProductsError) throw affiliateProductsError;

      if ((affiliateProducts || []).length > 0) {
        throw new Error(
          'Affiliate products cannot be purchased through Valuedam checkout. Please use the partner link on the product page.'
        );
      }

      const referral = await refreshStoredAffiliateReferral();

      const { data, error: rpcError } = await supabase.rpc(
        'store_create_order_with_proof_token_v2',
        {
          p_customer_name: form.customer_name.trim(),
          p_customer_phone: form.customer_phone.trim(),
          p_customer_email: form.customer_email.trim() || null,
          p_delivery_method: form.delivery_method,
          p_delivery_address:
            form.delivery_method === 'delivery'
              ? completeDeliveryAddress
              : null,
          p_delivery_zone_id:
            form.delivery_method === 'delivery'
              ? form.delivery_zone_id
              : null,
          p_pickup_location_id:
            form.delivery_method === 'pickup'
              ? form.pickup_location_id
              : null,
          p_customer_notes: form.customer_notes.trim() || null,
          p_items: payload,
          p_referral_id: referral?.id || null,
          p_visitor_token_hash: referral?.tokenHash || null,

          // Save the payment method selected at checkout.
          p_payment_method: selectedPaymentMethod,
        }
      );

      if (rpcError) throw rpcError;

      if (!data?.success || !data?.order_number) {
        throw new Error(
          'The order could not be confirmed. Please try again.'
        );
      }

      localStorage.removeItem(CART_KEY);
      window.dispatchEvent(new Event('valuedam-cart-updated'));

      const returnedOrderId =
        data.id ||
        data.order_id ||
        data.order?.id ||
        null;

      const createdOrder = {
        ...data,
        id: returnedOrderId,
        order_id: returnedOrderId,
        customer_email: form.customer_email.trim() || null,
        payment_status: 'unpaid',
        payment_method: selectedPaymentMethod,
      };

      setOrder(createdOrder);

      if (!data.payment_proof_upload_token) {
        setProofError(
          'Your order was created, but receipt upload authorization was not returned. Please save your order reference and contact the store before uploading a receipt.'
        );
      }

      window.scrollTo({
        top: 0,
        behavior: 'smooth',
      });

      // Paystack is started automatically only when it was selected at checkout.
      if (selectedPaymentMethod === 'paystack_card') {
        await handlePaystackPayment('card', createdOrder);
      } else if (
        selectedPaymentMethod === 'paystack_bank_transfer'
      ) {
        await handlePaystackPayment('bank_transfer', createdOrder);
      }
    } catch (err) {
      console.error('Store checkout failed:', err);

      setError(
        err?.message ||
          'We could not place your order. Please check your details and try again.'
      );
    } finally {
      setSubmitting(false);
    }
  }

  if (resumeOrderId && (resumeLoading || settingsLoading)) {
    return (
      <>
        <StoreHeader />
        <main className="store-checkout-page">
          <div className="store-checkout-empty">
            <LoaderCircle size={32} className="store-checkout-spinner" />
            <h1>Loading your order</h1>
            <p>
              Verifying your account and retrieving the existing order...
            </p>
          </div>
        </main>
        <StoreFooter />
      </>
    );
  }

  if (resumeOrderId && resumeError && !order) {
    return (
      <>
        <StoreHeader />
        <main className="store-checkout-page">
          <section className="store-checkout-empty">
            <AlertCircle size={42} />
            <h1>Unable to open this order</h1>
            <p>{resumeError}</p>
            <div className="store-checkout-paystack-actions">
              <Link
                to="/store/login"
                className="store-checkout-primary-button"
              >
                Log in
              </Link>
              <Link
                to="/store/account"
                className="store-checkout-copy-button"
              >
                Back to My Account
              </Link>
            </div>
          </section>
        </main>
        <StoreFooter />
      </>
    );
  }

  if (
    (settingsLoading || fulfilmentLoading) &&
    !settings &&
    !order
  ) {
    return (
      <>
        <StoreHeader />
        <main className="store-checkout-page">
          <div className="store-checkout-empty">
            <LoaderCircle
              size={32}
              className="store-checkout-spinner"
            />
            <h1>Preparing checkout</h1>
            <p>Loading payment and delivery information...</p>
          </div>
        </main>
        <StoreFooter />
      </>
    );
  }

  const orderIsCancelled =
    String(order?.order_status || '').toLowerCase() === 'cancelled';

  const orderIsPaid =
    String(order?.payment_status || '').toLowerCase() === 'paid';

  // RESUME EXISTING ORDER: PAYMENT RECOVERY SCREEN
  if (
    resumeOrderId &&
    order &&
    !orderIsPaid &&
    !orderIsCancelled
  ) {
    return (
      <>
        <StoreHeader />

        <main className="store-checkout-page">
          <Link to="/store/account" className="store-checkout-back">
            <ArrowLeft size={17} />
            Back to My Account
          </Link>

          <header className="store-checkout-header">
            <p className="store-checkout-eyebrow">
              VALUEDAM ONLINE STORE
            </p>
            <h1>Complete your payment</h1>
            <p>
              Continue payment for your existing order. No new order
              will be created.
            </p>
          </header>

          <section className="store-checkout-success">
            <div className="store-checkout-payment-heading">
              <ShoppingBag size={25} />
              <div>
                <h2>Existing order</h2>
                <p>
                  Your order has been retrieved from your customer account.
                </p>
              </div>
            </div>

            <div className="store-checkout-order-number">
              <span>Order number / payment reference</span>
              <strong>{order.order_number}</strong>
              <button
                type="button"
                className="store-checkout-copy-button"
                onClick={() =>
                  copyText(order.order_number, 'Order reference')
                }
              >
                <Copy size={15} />
                {copied === 'Order reference'
                  ? 'Copied'
                  : 'Copy reference'}
              </button>
            </div>

            {order.id && (
              <div className="store-checkout-order-number">
                <span>Internal database order ID</span>
                <strong style={{ overflowWrap: 'anywhere' }}>
                  {order.id}
                </strong>
                <button
                  type="button"
                  className="store-checkout-copy-button"
                  onClick={() => copyText(order.id, 'Order ID')}
                >
                  <Copy size={15} />
                  {copied === 'Order ID' ? 'Copied' : 'Copy order ID'}
                </button>
              </div>
            )}

            <div className="store-checkout-total">
              <span>Outstanding order total</span>
              <strong>{formatNaira(order.total)}</strong>
            </div>

            <div className="store-checkout-payment-panel">
              <div className="store-checkout-payment-heading">
                <ShieldCheck size={22} />
                <div>
                  <h2>Choose your payment method</h2>
                  <p>
                    Select an available method to complete payment for
                    this existing order.
                  </p>
                </div>
              </div>

              {settingsLoading ? (
                <p>
                  <LoaderCircle
                    size={17}
                    className="store-checkout-spinner"
                  />
                  {' '}Loading payment methods...
                </p>
              ) : (
                <div className="store-checkout-fulfilment-options">
                  {paystackCardAvailable && (
                    <button
                      type="button"
                      className={`store-checkout-payment-option ${
                        selectedPaymentMethod === 'paystack_card'
                          ? 'is-selected'
                          : ''
                      }`}
                      onClick={() => {
                        setSelectedPaymentMethod('paystack_card');
                        setPaystackError('');
                        setPaystackMessage('');
                        setProofError('');
                      }}
                      aria-pressed={
                        selectedPaymentMethod === 'paystack_card'
                      }
                      disabled={
                        paystackSubmitting || paystackChecking
                      }
                    >
                      <CreditCard size={24} />
                      <div>
                        <strong>Paystack — Card</strong>
                        <p>
                          Pay securely with your debit or credit card.
                        </p>
                      </div>
                      {selectedPaymentMethod === 'paystack_card' && (
                        <CheckCircle2 size={19} />
                      )}
                    </button>
                  )}

                  {paystackBankTransferAvailable && (
                    <button
                      type="button"
                      className={`store-checkout-payment-option ${
                        selectedPaymentMethod ===
                        'paystack_bank_transfer'
                          ? 'is-selected'
                          : ''
                      }`}
                      onClick={() => {
                        setSelectedPaymentMethod(
                          'paystack_bank_transfer'
                        );
                        setPaystackError('');
                        setPaystackMessage('');
                        setProofError('');
                      }}
                      aria-pressed={
                        selectedPaymentMethod ===
                        'paystack_bank_transfer'
                      }
                      disabled={
                        paystackSubmitting || paystackChecking
                      }
                    >
                      <Wallet size={24} />
                      <div>
                        <strong>Paystack — Bank Transfer</strong>
                        <p>
                          Complete payment through Paystack's secure
                          bank-transfer checkout.
                        </p>
                      </div>
                      {selectedPaymentMethod ===
                        'paystack_bank_transfer' && (
                        <CheckCircle2 size={19} />
                      )}
                    </button>
                  )}

                  {manualBankAvailable && (
                    <button
                      type="button"
                      className={`store-checkout-payment-option ${
                        selectedPaymentMethod ===
                        'manual_bank_transfer'
                          ? 'is-selected'
                          : ''
                      }`}
                      onClick={() => {
                        setSelectedPaymentMethod(
                          'manual_bank_transfer'
                        );
                        setPaystackError('');
                        setPaystackMessage('');
                        setProofError('');
                      }}
                      aria-pressed={
                        selectedPaymentMethod ===
                        'manual_bank_transfer'
                      }
                      disabled={
                        paystackSubmitting ||
                        paystackChecking ||
                        proofTokenLoading ||
                        proofSubmitting
                      }
                    >
                      <Building2 size={24} />
                      <div>
                        <strong>Manual Bank Transfer</strong>
                        <p>
                          Transfer directly to the Valuedam bank account.
                        </p>
                      </div>
                      {selectedPaymentMethod ===
                        'manual_bank_transfer' && (
                        <CheckCircle2 size={19} />
                      )}
                    </button>
                  )}

                  {!hasAvailablePaymentMethod && (
                    <div className="store-checkout-error" role="alert">
                      No payment methods are currently available.
                      Please contact the store for assistance.
                    </div>
                  )}
                </div>
              )}

              {selectedPaymentMethod === 'manual_bank_transfer' &&
                manualBankAvailable && (
                  <div className="store-checkout-bank-preview">
                    <h3>Manual bank transfer details</h3>

                    <div className="store-checkout-bank-row">
                      <span>Bank</span>
                      <strong>{settings.bank_name}</strong>
                    </div>

                    <div className="store-checkout-bank-row">
                      <span>Account name</span>
                      <strong>{settings.bank_account_name}</strong>
                    </div>

                    <div className="store-checkout-bank-row">
                      <span>Account number</span>
                      <strong>{settings.bank_account_number}</strong>
                      <button
                        type="button"
                        className="store-checkout-copy-button"
                        onClick={() =>
                          copyText(
                            settings.bank_account_number,
                            'Account number'
                          )
                        }
                      >
                        <Copy size={15} />
                        {copied === 'Account number'
                          ? 'Copied'
                          : 'Copy'}
                      </button>
                    </div>

                    {settings.bank_transfer_instructions && (
                      <p className="store-checkout-bank-instructions">
                        {settings.bank_transfer_instructions}
                      </p>
                    )}

                    <div className="store-checkout-payment-warning">
                      <AlertCircle size={18} />
                      <p>
                        Use your existing order number as the transfer
                        narration. After making the transfer, use the
                        button below to submit your receipt for
                        verification. Do not create another order.
                      </p>
                    </div>

                    {proofSubmitted ? (
                      <div
                        className="store-checkout-proof-success"
                        role="status"
                      >
                        <CheckCircle2 size={20} />
                        <div>
                          <strong>Receipt submitted for review</strong>
                          <p>
                            Your receipt has been submitted successfully.
                            Your order remains unpaid until Valuedam
                            verifies the transfer. Please do not pay again.
                          </p>
                        </div>
                      </div>
                    ) : order.payment_proof_upload_token ? (
                      <form
                        onSubmit={handleProofSubmit}
                        className="store-checkout-proof-form"
                      >
                        <h3>Upload transfer receipt</h3>
                        <p>
                          Select your bank-transfer receipt and submit it
                          for payment verification.
                        </p>

                        <label className="store-checkout-field">
                          Receipt file <span>*</span>
                          <input
                            type="file"
                            accept="image/jpeg,image/png,image/webp,application/pdf"
                            onChange={(event) => {
                              setProofFile(
                                event.target.files?.[0] || null
                              );
                              setProofError('');
                            }}
                            required
                            disabled={proofSubmitting}
                          />
                          <small>
                            JPEG, PNG, WebP or PDF. Maximum size: 5 MB.
                          </small>
                        </label>

                        {proofFile && (
                          <p className="store-checkout-proof-file">
                            <FileText size={16} />
                            {proofFile.name} ·{' '}
                            {(proofFile.size / (1024 * 1024)).toFixed(2)} MB
                          </p>
                        )}

                        <label className="store-checkout-field">
                          Note for the store <small>Optional</small>
                          <textarea
                            value={proofNote}
                            onChange={(event) =>
                              setProofNote(event.target.value)
                            }
                            maxLength={1000}
                            rows={3}
                            placeholder="For example, transfer time or sender name"
                            disabled={proofSubmitting}
                          />
                        </label>

                        {proofError && (
                          <div
                            className="store-checkout-error"
                            role="alert"
                          >
                            {proofError}
                          </div>
                        )}

                        <button
                          type="submit"
                          className="store-checkout-primary-button store-checkout-submit"
                          disabled={proofSubmitting || !proofFile}
                        >
                          {proofSubmitting ? (
                            <>
                              <LoaderCircle
                                size={18}
                                className="store-checkout-spinner"
                              />
                              Uploading receipt...
                            </>
                          ) : (
                            <>
                              <Upload size={18} />
                              Submit receipt for review
                            </>
                          )}
                        </button>

                        <p className="store-checkout-secure-note">
                          <ShieldCheck size={16} />
                          Your receipt is stored privately and is only for
                          payment verification.
                        </p>
                      </form>
                    ) : (
                      <div>
                        {proofError && (
                          <div
                            className="store-checkout-error"
                            role="alert"
                          >
                            {proofError}
                          </div>
                        )}

                        <button
                          type="button"
                          className="store-checkout-primary-button store-checkout-submit"
                          onClick={handlePrepareExistingOrderProofUpload}
                          disabled={
                            proofTokenLoading ||
                            proofSubmitting ||
                            !customerUser?.id ||
                            orderIsPaid ||
                            orderIsCancelled
                          }
                        >
                          {proofTokenLoading ? (
                            <>
                              <LoaderCircle
                                size={18}
                                className="store-checkout-spinner"
                              />
                              Preparing receipt upload...
                            </>
                          ) : (
                            <>
                              <Upload size={18} />
                              Confirm Payment &amp; Upload Receipt
                            </>
                          )}
                        </button>
                      </div>
                    )}
                  </div>
                )}

              {selectedPaymentMethod?.startsWith('paystack_') && (
                <div className="store-checkout-bank-preview">
                  <ShieldCheck size={18} />
                  <p>
                    You will be redirected to Paystack to pay for this
                    existing order. The order will only be marked as paid
                    after the payment is securely verified.
                  </p>
                </div>
              )}

              {settings?.paystack_enabled &&
                settings?.paystack_mode === 'test' && (
                  <p className="store-checkout-summary-note">
                    Paystack is currently in test mode. Test transactions
                    will not collect real money.
                  </p>
                )}

              {paystackError && (
                <div className="store-checkout-error" role="alert">
                  {paystackError}
                  <p>
                    Your existing order has not been replaced. Do not
                    create another order or make another payment until
                    you have checked the payment status.
                  </p>
                </div>
              )}

              {paystackMessage && (
                <div
                  className="store-checkout-proof-success"
                  role="status"
                >
                  <CheckCircle2 size={20} />
                  <p>{paystackMessage}</p>
                </div>
              )}

              {paystackChecking && (
                <p
                  className="store-checkout-secure-note"
                  role="status"
                >
                  <LoaderCircle
                    size={16}
                    className="store-checkout-spinner"
                  />
                  {' '}Verifying payment securely. Please do not pay again.
                </p>
              )}

              {selectedPaymentMethod?.startsWith('paystack_') && (
                <button
                  type="button"
                  className="store-checkout-primary-button store-checkout-submit"
                  disabled={
                    settingsLoading ||
                    paystackSubmitting ||
                    paystackChecking
                  }
                  onClick={() => {
                    const channel =
                      selectedPaymentMethod === 'paystack_card'
                        ? 'card'
                        : 'bank_transfer';

                    void handlePaystackPayment(channel, {
                      ...order,
                      payment_method: selectedPaymentMethod,
                    });
                  }}
                >
                  {paystackSubmitting ? (
                    <>
                      <LoaderCircle
                        size={18}
                        className="store-checkout-spinner"
                      />
                      Connecting to Paystack...
                    </>
                  ) : paystackChecking ? (
                    'Verifying payment...'
                  ) : (
                    <>
                      Continue to Paystack
                      {' · '}
                      {formatNaira(order.total)}
                    </>
                  )}
                </button>
              )}

              <Link
                to="/store/account"
                className="store-checkout-copy-button"
              >
                Back to My Account
              </Link>
            </div>
          </section>
        </main>

        <StoreFooter />
      </>
    );
  }

  // ORDINARY ORDER CONFIRMATION SCREEN
  if (order) {
    return (
      <>
        <StoreHeader />
        <main className="store-checkout-page">
          <section className="store-checkout-success">
            <div className="store-checkout-success-icon">
              <CheckCircle2 size={42} />
            </div>

            <p className="store-checkout-eyebrow">ORDER RECEIVED</p>

            <h1>
              {order.payment_status === 'paid'
                ? 'Payment confirmed!'
                : 'Thank you for your order!'}
            </h1>

            <p>
              {order.payment_status === 'paid'
                ? 'Your payment has been verified successfully. Your order is now marked as paid.'
                : orderIsCancelled
                  ? 'This order has been cancelled. Payment is disabled for cancelled orders.'
                  : resumeOrderId
                    ? 'You are viewing an existing order. No new order has been created.'
                    : order.payment_method === 'manual_bank_transfer'
                      ? 'Your order has been created. Complete your manual bank transfer using the account details below, then submit your receipt for verification.'
                      : 'Your order has been created and your selected Paystack payment is being processed. Your order remains unpaid until payment is verified.'}
            </p>

            <div className="store-checkout-order-number">
              <span>Order number / payment reference</span>
              <strong>{order.order_number}</strong>
              <button
                type="button"
                className="store-checkout-copy-button"
                onClick={() =>
                  copyText(order.order_number, 'Order reference')
                }
              >
                <Copy size={15} />
                {copied === 'Order reference'
                  ? 'Copied'
                  : 'Copy reference'}
              </button>
            </div>

            {order.id && (
              <div className="store-checkout-order-number">
                <span>Internal database order ID</span>
                <strong style={{ overflowWrap: 'anywhere' }}>
                  {order.id}
                </strong>
                <button
                  type="button"
                  className="store-checkout-copy-button"
                  onClick={() => copyText(order.id, 'Order ID')}
                >
                  <Copy size={15} />
                  {copied === 'Order ID' ? 'Copied' : 'Copy order ID'}
                </button>
              </div>
            )}

            <div className="store-checkout-total">
              <span>Order total</span>
              <strong>{formatNaira(order.total)}</strong>
            </div>

            {paystackError &&
              order.payment_method !== 'manual_bank_transfer' && (
                <div className="store-checkout-error" role="alert">
                  {paystackError}
                  <p>
                    Please do not place another order or make another
                    payment. Keep your order reference when contacting
                    the store.
                  </p>
                </div>
              )}

            {paystackMessage && (
              <div
                className="store-checkout-proof-success"
                role="status"
              >
                <CheckCircle2 size={20} />
                <p>{paystackMessage}</p>
              </div>
            )}

            {paystackChecking && (
              <p
                className="store-checkout-secure-note"
                role="status"
              >
                <LoaderCircle
                  size={16}
                  className="store-checkout-spinner"
                />
                Checking payment status securely. Please do not refresh
                or pay again.
              </p>
            )}

            <div className="store-checkout-payment-panel">
              <div className="store-checkout-payment-heading">
                {order.delivery_method === 'pickup' ? (
                  <Store size={22} />
                ) : (
                  <Truck size={22} />
                )}
                <div>
                  <h2>
                    {order.delivery_method === 'pickup'
                      ? 'Pickup information'
                      : 'Delivery information'}
                  </h2>
                  <p>
                    {order.delivery_method === 'pickup'
                      ? 'Your selected approved pickup location.'
                      : 'Your selected delivery destination.'}
                  </p>
                </div>
              </div>

              <div className="store-checkout-bank-row">
                <span>Fulfilment method</span>
                <strong>
                  {order.delivery_method === 'pickup'
                    ? 'Pickup'
                    : 'Delivery'}
                </strong>
              </div>

              <div className="store-checkout-bank-row">
                <span>Dispatch origin</span>
                <strong>
                  {order.dispatch_location_name ||
                    'See your order details'}
                </strong>
              </div>

              {order.delivery_method === 'pickup' ? (
                <div className="store-checkout-bank-row">
                  <span>Pickup location</span>
                  <strong>
                    {order.pickup_location ||
                      'See your order details'}
                  </strong>
                </div>
              ) : (
                <>
                  <div className="store-checkout-bank-row">
                    <span>Delivery state</span>
                    <strong>
                      {order.delivery_state ||
                        order.delivery_zone_name ||
                        'Selected state'}
                    </strong>
                  </div>

                  <div className="store-checkout-bank-row">
                    <span>Full delivery address</span>
                    <strong>
                      {order.delivery_address ||
                        completeDeliveryAddress}
                    </strong>
                  </div>

                  {order.estimated_delivery_days && (
                    <div className="store-checkout-bank-row">
                      <span>Estimated delivery</span>
                      <strong>
                        {order.estimated_delivery_days} day(s)
                      </strong>
                    </div>
                  )}
                </>
              )}

              <div className="store-checkout-bank-row">
                <span>Delivery fee</span>
                <strong>{formatNaira(order.delivery_fee)}</strong>
              </div>
            </div>

            {/* MANUAL BANK DETAILS: ONLY FOR MANUAL BANK TRANSFER */}
            {order.payment_status !== 'paid' &&
              !orderIsCancelled &&
              order.payment_method === 'manual_bank_transfer' &&
              manualBankAvailable && (
                <div className="store-checkout-payment-panel">
                  <div className="store-checkout-payment-heading">
                    <Wallet size={22} />
                    <div>
                      <h2>Manual bank transfer details</h2>
                      <p>
                        Use your order number as the transfer narration.
                      </p>
                    </div>
                  </div>

                  <div className="store-checkout-bank-row">
                    <span>Bank</span>
                    <strong>{settings.bank_name}</strong>
                  </div>

                  <div className="store-checkout-bank-row">
                    <span>Account name</span>
                    <strong>{settings.bank_account_name}</strong>
                  </div>

                  <div className="store-checkout-bank-row">
                    <span>Account number</span>
                    <strong>{settings.bank_account_number}</strong>
                    <button
                      type="button"
                      className="store-checkout-copy-button"
                      aria-label="Copy bank account number"
                      onClick={() =>
                        copyText(
                          settings.bank_account_number,
                          'Account number'
                        )
                      }
                    >
                      <Copy size={15} />
                      {copied === 'Account number'
                        ? 'Copied!'
                        : 'Copy'}
                    </button>
                  </div>

                  {settings.bank_transfer_instructions && (
                    <p className="store-checkout-bank-instructions">
                      {settings.bank_transfer_instructions}
                    </p>
                  )}

                  <div className="store-checkout-payment-warning">
                    <AlertCircle size={18} />
                    <p>
                      Keep your transfer receipt. Do not make a second
                      payment for the same order. Your order is not marked
                      paid until the store verifies your transfer.
                    </p>
                  </div>
                </div>
              )}

            {/* RECEIPT UPLOAD: ONLY FOR NORMAL NEW ORDERS */}
            {order.payment_status !== 'paid' &&
              !orderIsCancelled &&
              order.payment_method === 'manual_bank_transfer' &&
              !resumeOrderId &&
              manualBankAvailable && (
                <section className="store-checkout-payment-panel store-checkout-proof-panel">
                  <div className="store-checkout-payment-heading">
                    <FileText size={22} />
                    <div>
                      <h2>Upload transfer receipt</h2>
                      <p>
                        Submit your proof of payment for the store to review.
                      </p>
                    </div>
                  </div>

                  {proofSubmitted ? (
                    <div
                      className="store-checkout-proof-success"
                      role="status"
                    >
                      <CheckCircle2 size={20} />
                      <div>
                        <strong>Receipt submitted for review</strong>
                        <p>
                          Your order is still unpaid until an administrator
                          verifies the transfer. Please do not pay again
                          for this order.
                        </p>
                      </div>
                    </div>
                  ) : order.payment_proof_upload_token ? (
                    <form
                      onSubmit={handleProofSubmit}
                      className="store-checkout-proof-form"
                    >
                      <label className="store-checkout-field">
                        Receipt file <span>*</span>
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp,application/pdf"
                          onChange={(event) => {
                            setProofFile(
                              event.target.files?.[0] || null
                            );
                            setProofError('');
                          }}
                          required
                          disabled={proofSubmitting}
                        />
                        <small>
                          JPEG, PNG, WebP or PDF. Maximum size: 5 MB.
                        </small>
                      </label>

                      {proofFile && (
                        <p className="store-checkout-proof-file">
                          <FileText size={16} />
                          {proofFile.name} ·{' '}
                          {(proofFile.size / (1024 * 1024)).toFixed(2)} MB
                        </p>
                      )}

                      <label className="store-checkout-field">
                        Note for the store <small>Optional</small>
                        <textarea
                          value={proofNote}
                          onChange={(event) =>
                            setProofNote(event.target.value)
                          }
                          maxLength={1000}
                          rows={3}
                          placeholder="For example, transfer time or sender name"
                          disabled={proofSubmitting}
                        />
                      </label>

                      {proofError && (
                        <div
                          className="store-checkout-error"
                          role="alert"
                        >
                          {proofError}
                        </div>
                      )}

                      <button
                        type="submit"
                        className="store-checkout-primary-button store-checkout-submit"
                        disabled={proofSubmitting || !proofFile}
                      >
                        {proofSubmitting ? (
                          <>
                            <LoaderCircle
                              size={18}
                              className="store-checkout-spinner"
                            />
                            Uploading receipt...
                          </>
                        ) : (
                          <>
                            <Upload size={18} />
                            Submit receipt for review
                          </>
                        )}
                      </button>

                      <p className="store-checkout-secure-note">
                        <ShieldCheck size={16} />
                        Your receipt is stored privately and is only for
                        payment verification.
                      </p>
                    </form>
                  ) : (
                    <div
                      className="store-checkout-error"
                      role="alert"
                    >
                      {proofError ||
                        'Receipt upload authorization is unavailable for this order. Please contact the store with your order reference.'}
                    </div>
                  )}
                </section>
              )}

            {orderIsCancelled && (
              <div
                className="store-checkout-error"
                role="status"
              >
                This order is cancelled. Please contact the store if you
                believe this is a mistake.
              </div>
            )}

            {resumeOrderId && (
              <Link
                to="/store/account"
                className="store-checkout-copy-button"
              >
                Back to My Account
              </Link>
            )}

            <Link
              to="/store"
              className="store-checkout-primary-button"
            >
              Continue shopping
            </Link>
          </section>
        </main>
        <StoreFooter />
      </>
    );
  }

  if (!resumeOrderId && !cart.length) {
    return (
      <>
        <StoreHeader />
        <main className="store-checkout-page">
          <section className="store-checkout-empty">
            <ShoppingBag size={42} />
            <h1>Your cart is empty</h1>
            <p>
              Add products to your cart before proceeding to checkout.
            </p>
            <Link
              to="/store"
              className="store-checkout-primary-button"
            >
              Browse the store
            </Link>
          </section>
        </main>
        <StoreFooter />
      </>
    );
  }

  if (resumeOrderId) {
    return (
      <>
        <StoreHeader />
        <main className="store-checkout-page">
          <section className="store-checkout-empty">
            <AlertCircle size={42} />
            <h1>Order unavailable</h1>
            <p>
              We could not load this order for payment. Please return to My
              Account and try again.
            </p>
            <Link
              to="/store/account"
              className="store-checkout-primary-button"
            >
              Back to My Account
            </Link>
          </section>
        </main>
        <StoreFooter />
      </>
    );
  }

  return (
    <>
      <StoreHeader />

      <main className="store-checkout-page">
        <Link to="/store/cart" className="store-checkout-back">
          <ArrowLeft size={17} />
          Back to cart
        </Link>

        <header className="store-checkout-header">
          <p className="store-checkout-eyebrow">
            {settings?.store_name || 'VALUEDAM ONLINE STORE'}
          </p>
          <h1>Checkout</h1>
          <p>
            Enter your contact and fulfilment details, then choose how you
            want to pay.
          </p>
        </header>

        {/* VALUEDAM STORE CHECKOUT ACCOUNT NOTICE START */}
        {customerUser ? (
          <div className="store-checkout-bank-preview" role="status">
            <strong>
              You're signed in as{' '}
              {customerUser.email || 'a Valuedam customer'}.
            </strong>
            <p>
              Your saved name, phone number and email have been used to
              prefill your contact information. You can review or change
              those details before placing your order.
            </p>
            <Link to="/store/account">
              View your customer account
            </Link>
          </div>
        ) : (
          <div className="store-checkout-bank-preview">
            <strong>Checking out as a guest?</strong>
            <p>
              You can place an order without an account, or{' '}
              <Link to="/store/login">log in</Link> to use your saved
              customer details and view account-linked orders.
            </p>
          </div>
        )}
        {/* VALUEDAM STORE CHECKOUT ACCOUNT NOTICE END */}

        {!hasAvailablePaymentMethod && !settingsLoading && (
          <div className="store-checkout-error" role="alert">
            All payment methods are currently unavailable. Please contact
            the store before placing an order.
          </div>
        )}

        {fulfilmentError && (
          <div className="store-checkout-error" role="alert">
            {fulfilmentError}
          </div>
        )}

        <div className="store-checkout-layout">
          <form
            className="store-checkout-form"
            onSubmit={handleSubmit}
          >
            {/* CONTACT INFORMATION */}
            <section className="store-checkout-section">
              <div className="store-checkout-section-heading">
                <span className="store-checkout-step">1</span>
                <div>
                  <h2>Contact information</h2>
                  <p>How can we reach you about your order?</p>
                </div>
              </div>

              <div className="store-checkout-fields">
                <label className="store-checkout-field">
                  Full name <span>*</span>
                  <input
                    name="customer_name"
                    value={form.customer_name}
                    onChange={updateField}
                    autoComplete="name"
                    maxLength={150}
                    required
                    placeholder="Enter your full name"
                  />
                </label>

                <label className="store-checkout-field">
                  Phone number <span>*</span>
                  <input
                    name="customer_phone"
                    type="tel"
                    value={form.customer_phone}
                    onChange={updateField}
                    autoComplete="tel"
                    maxLength={30}
                    required
                    placeholder="e.g. 08012345678"
                  />
                </label>

                <label className="store-checkout-field store-checkout-field-full">
                  Email address{' '}
                  {selectedPaymentMethod.startsWith('paystack_') ? (
                    <span>*</span>
                  ) : (
                    <small>Optional</small>
                  )}
                  <input
                    name="customer_email"
                    type="email"
                    value={form.customer_email}
                    onChange={updateField}
                    autoComplete="email"
                    maxLength={254}
                    placeholder="you@example.com"
                    required={selectedPaymentMethod.startsWith('paystack_')}
                  />
                  {selectedPaymentMethod.startsWith('paystack_') && (
                    <small>
                      Paystack requires an email address to process your
                      payment.
                    </small>
                  )}
                </label>
              </div>
            </section>

            {/* DELIVERY OR PICKUP */}
            <section className="store-checkout-section">
              <div className="store-checkout-section-heading">
                <span className="store-checkout-step">2</span>
                <div>
                  <h2>Delivery or pickup</h2>
                  <p>
                    <MapPin size={14} />
                    Choose how you want to receive your order.
                  </p>
                </div>
              </div>

              {dispatchLocation && (
                <div className="store-checkout-bank-preview">
                  <div className="store-checkout-payment-heading">
                    <Package size={21} />
                    <div>
                      <h3>Product dispatch origin</h3>
                      <p>
                        Your products will be dispatched from this location.
                      </p>
                    </div>
                  </div>

                  <strong>{dispatchLocation.location_name}</strong>
                  <p>
                    {dispatchLocation.city}, {dispatchLocation.state}
                  </p>
                </div>
              )}

              <div className="store-checkout-fields">
                <div className="store-checkout-field store-checkout-field-full">
                  <span>
                    Fulfilment method <span>*</span>
                  </span>

                  <div className="store-checkout-fulfilment-options">
                    <button
                      type="button"
                      className={`store-checkout-payment-option ${
                        form.delivery_method === 'delivery'
                          ? 'is-selected'
                          : ''
                      }`}
                      onClick={() => changeDeliveryMethod('delivery')}
                      aria-pressed={form.delivery_method === 'delivery'}
                      disabled={fulfilmentLoading || submitting}
                    >
                      <Truck size={23} />
                      <div>
                        <strong>Delivery</strong>
                        <p>
                          Have your order delivered to your address.
                        </p>
                      </div>
                    </button>

                    <button
                      type="button"
                      className={`store-checkout-payment-option ${
                        form.delivery_method === 'pickup'
                          ? 'is-selected'
                          : ''
                      }`}
                      onClick={() => changeDeliveryMethod('pickup')}
                      aria-pressed={form.delivery_method === 'pickup'}
                      disabled={
                        fulfilmentLoading ||
                        submitting ||
                        pickupLocations.length === 0 ||
                        Boolean(fulfilmentError)
                      }
                    >
                      <Store size={23} />
                      <div>
                        <strong>Pickup</strong>
                        <p>
                          {pickupLocations.length
                            ? 'Collect from an approved pickup location.'
                            : 'No approved pickup locations are currently available.'}
                        </p>
                      </div>
                    </button>
                  </div>
                </div>

                {fulfilmentLoading ? (
                  <div className="store-checkout-field store-checkout-field-full">
                    <p>
                      <LoaderCircle
                        size={16}
                        className="store-checkout-spinner"
                      />
                      {' '}Loading delivery and pickup options...
                    </p>
                  </div>
                ) : form.delivery_method === 'delivery' ? (
                  <>
                    <label className="store-checkout-field store-checkout-field-full">
                      <span className="checkout-address-label">
                        <MapPinned size={17} />
                        Delivery state <span>*</span>
                      </span>

                      <select
                        className="checkout-enhanced-select"
                        name="delivery_zone_id"
                        value={form.delivery_zone_id}
                        onChange={updateField}
                        required
                        disabled={
                          !deliveryZones.length ||
                          submitting ||
                          Boolean(fulfilmentError)
                        }
                      >
                        <option value="">Choose your state</option>
                        {deliveryZones.map((zone) => (
                          <option key={zone.id} value={zone.id}>
                            {zone.state}
                          </option>
                        ))}
                      </select>

                      <small>
                        Select the state where you want your order delivered.
                      </small>

                      {!deliveryZones.length && (
                        <small>
                          No active delivery states are available yet.
                          Please contact the store.
                        </small>
                      )}
                    </label>

                    {selectedZone && (
                      <>
                        <div className="checkout-address-intro store-checkout-field-full">
                          <div className="checkout-address-intro-icon">
                            <Navigation size={20} />
                          </div>
                          <div>
                            <strong>
                              Where should we deliver your order?
                            </strong>
                            <p>
                              Enter your correct location details. This
                              helps our delivery team find you.
                            </p>
                          </div>
                        </div>

                        <label className="store-checkout-field">
                          <span className="checkout-address-label">
                            <Building2 size={16} />
                            Local Government Area (LGA) <span>*</span>
                          </span>
                          <input
                            name="delivery_lga"
                            value={form.delivery_lga}
                            onChange={updateField}
                            maxLength={120}
                            required
                            autoComplete="address-level2"
                            placeholder="e.g. Nassarawa"
                            disabled={submitting}
                          />
                        </label>

                        <label className="store-checkout-field">
                          <span className="checkout-address-label">
                            <MapPin size={16} />
                            City / Town <span>*</span>
                          </span>
                          <input
                            name="delivery_city"
                            value={form.delivery_city}
                            onChange={updateField}
                            maxLength={120}
                            required
                            placeholder="Enter your city or town"
                            disabled={submitting}
                          />
                        </label>

                        <label className="store-checkout-field store-checkout-field-full">
                          <span className="checkout-address-label">
                            <Home size={16} />
                            Street / House address <span>*</span>
                          </span>
                          <textarea
                            name="delivery_street"
                            value={form.delivery_street}
                            onChange={updateField}
                            maxLength={500}
                            required
                            rows={3}
                            autoComplete="street-address"
                            placeholder="Enter house number, street name, estate or building name"
                            disabled={submitting}
                          />
                        </label>

                        <label className="store-checkout-field store-checkout-field-full">
                          <span className="checkout-address-label">
                            <Navigation size={16} />
                            Landmark / Additional directions
                            <small>Optional</small>
                          </span>
                          <textarea
                            name="delivery_directions"
                            value={form.delivery_directions}
                            onChange={updateField}
                            maxLength={500}
                            rows={2}
                            placeholder="Nearby landmark, bus stop, gate colour or directions to help locate you"
                            disabled={submitting}
                          />
                        </label>

                        <div className="store-checkout-field store-checkout-field-full">
                          <div className="checkout-fulfilment-card">
                            <div className="checkout-fulfilment-card-heading">
                              <div className="checkout-fulfilment-card-icon">
                                <Truck size={21} />
                              </div>
                              <div>
                                <strong>Delivery information</strong>
                                <p>
                                  Your delivery estimate for this order
                                </p>
                              </div>
                            </div>

                            <div className="checkout-fulfilment-detail">
                              <span>Destination state</span>
                              <strong>{selectedZone.state}</strong>
                            </div>

                            <div className="checkout-fulfilment-detail">
                              <span>Dispatch origin</span>
                              <strong>
                                {dispatchLocation?.location_name ||
                                  'Checking...'}
                              </strong>
                            </div>

                            <div className="checkout-fulfilment-detail">
                              <span>Delivery fee</span>
                              <strong>
                                {selectedRate
                                  ? formatNaira(selectedRate.delivery_fee)
                                  : 'Not configured'}
                              </strong>
                            </div>

                            {selectedRate?.estimated_delivery_days && (
                              <div className="checkout-fulfilment-detail">
                                <span>Estimated delivery</span>
                                <strong>
                                  {selectedRate.estimated_delivery_days} day(s)
                                </strong>
                              </div>
                            )}

                            {!selectedRate && (
                              <div className="store-checkout-payment-warning">
                                <AlertCircle size={18} />
                                <p>
                                  {deliveryRatesError ||
                                    `Delivery pricing from ${
                                      dispatchLocation?.location_name ||
                                      'this dispatch location'
                                    } to ${
                                      selectedZone.state
                                    } has not yet been configured. You cannot place a delivery order for this destination at this time. Please choose pickup or contact the store.`}
                                </p>
                              </div>
                            )}

                            {selectedRate && (
                              <p className="checkout-fulfilment-hint">
                                <Clock size={15} />
                                Delivery timing is an estimate and will be
                                confirmed by the store.
                              </p>
                            )}
                          </div>
                        </div>
                      </>
                    )}
                  </>
                ) : (
                  <>
                    <label className="store-checkout-field store-checkout-field-full">
                      <span className="checkout-address-label">
                        <Store size={17} />
                        Approved pickup location <span>*</span>
                      </span>

                      <select
                        className="checkout-enhanced-select"
                        name="pickup_location_id"
                        value={form.pickup_location_id}
                        onChange={updateField}
                        required
                        disabled={
                          !pickupLocations.length || submitting
                        }
                      >
                        <option value="">
                          Choose a pickup location
                        </option>
                        {pickupLocations.map((location) => (
                          <option
                            key={location.id}
                            value={location.id}
                          >
                            {location.location_name} — {location.city},{' '}
                            {location.state}
                          </option>
                        ))}
                      </select>

                      <small>
                        Choose one of the approved Valuedam pickup points.
                      </small>

                      {!pickupLocations.length && (
                        <small>
                          No approved pickup locations are currently
                          available.
                        </small>
                      )}
                    </label>

                    {selectedPickupLocation && (
                      <div className="store-checkout-field store-checkout-field-full">
                        <div className="checkout-fulfilment-card checkout-pickup-card">
                          <div className="checkout-fulfilment-card-heading">
                            <div className="checkout-fulfilment-card-icon">
                              <MapPin size={21} />
                            </div>
                            <div>
                              <span className="checkout-pickup-approved">
                                <CheckCircle2 size={14} />
                                Approved pickup point
                              </span>
                              <strong>
                                {selectedPickupLocation.location_name}
                              </strong>
                            </div>
                          </div>

                          <div className="checkout-pickup-address">
                            <MapPinned size={19} />
                            <div>
                              <span>Full pickup address</span>
                              <strong>
                                {selectedPickupLocation.address}
                              </strong>
                              <p>
                                {selectedPickupLocation.city},{' '}
                                {selectedPickupLocation.state}
                              </p>
                            </div>
                          </div>

                          {selectedPickupLocation.instructions && (
                            <div className="checkout-pickup-instructions">
                              <AlertCircle size={17} />
                              <div>
                                <strong>Pickup instructions</strong>
                                <p>
                                  {selectedPickupLocation.instructions}
                                </p>
                              </div>
                            </div>
                          )}

                          <div className="checkout-fulfilment-detail checkout-pickup-fee">
                            <span>Pickup fee</span>
                            <strong>{formatNaira(0)}</strong>
                          </div>
                        </div>
                      </div>
                    )}
                  </>
                )}

                <label className="store-checkout-field store-checkout-field-full">
                  Order / fulfilment notes <small>Optional</small>
                  <textarea
                    name="customer_notes"
                    value={form.customer_notes}
                    onChange={updateField}
                    maxLength={2000}
                    rows={3}
                    placeholder="Any other useful instructions for the store"
                    disabled={submitting}
                  />
                </label>
              </div>
            </section>

            {/* PAYMENT METHOD SELECTION */}
            <section className="store-checkout-section">
              <div className="store-checkout-section-heading">
                <span className="store-checkout-step">3</span>
                <div>
                  <h2>Payment method</h2>
                  <p>
                    Select how you want to pay before placing your order.
                  </p>
                </div>
              </div>

              {settingsLoading ? (
                <div className="store-checkout-bank-preview">
                  <LoaderCircle
                    size={17}
                    className="store-checkout-spinner"
                  />
                  {' '}Loading available payment methods...
                </div>
              ) : !hasAvailablePaymentMethod ? (
                <div className="store-checkout-error" role="alert">
                  No payment methods are currently available. Please contact
                  the store.
                </div>
              ) : (
                <div className="store-checkout-fulfilment-options">
                  {paystackCardAvailable && (
                    <button
                      type="button"
                      className={`store-checkout-payment-option ${
                        selectedPaymentMethod === 'paystack_card'
                          ? 'is-selected'
                          : ''
                      }`}
                      onClick={() => {
                        setSelectedPaymentMethod('paystack_card');
                        setError('');
                      }}
                      aria-pressed={
                        selectedPaymentMethod === 'paystack_card'
                      }
                      disabled={submitting || paystackSubmitting}
                    >
                      <CreditCard size={24} />
                      <div>
                        <strong>Paystack — Card</strong>
                        <p>
                          Pay securely with your debit or credit card.
                          You will be redirected to Paystack after placing
                          your order.
                        </p>
                      </div>
                      {selectedPaymentMethod === 'paystack_card' && (
                        <CheckCircle2 size={19} />
                      )}
                    </button>
                  )}

                  {paystackBankTransferAvailable && (
                    <button
                      type="button"
                      className={`store-checkout-payment-option ${
                        selectedPaymentMethod ===
                        'paystack_bank_transfer'
                          ? 'is-selected'
                          : ''
                      }`}
                      onClick={() => {
                        setSelectedPaymentMethod(
                          'paystack_bank_transfer'
                        );
                        setError('');
                      }}
                      aria-pressed={
                        selectedPaymentMethod ===
                        'paystack_bank_transfer'
                      }
                      disabled={submitting || paystackSubmitting}
                    >
                      <Wallet size={24} />
                      <div>
                        <strong>Paystack — Bank Transfer</strong>
                        <p>
                          Pay through Paystack's secure bank-transfer
                          checkout. You will be redirected after placing
                          your order.
                        </p>
                      </div>
                      {selectedPaymentMethod ===
                        'paystack_bank_transfer' && (
                        <CheckCircle2 size={19} />
                      )}
                    </button>
                  )}

                  {manualBankAvailable && (
                    <button
                      type="button"
                      className={`store-checkout-payment-option ${
                        selectedPaymentMethod === 'manual_bank_transfer'
                          ? 'is-selected'
                          : ''
                      }`}
                      onClick={() => {
                        setSelectedPaymentMethod('manual_bank_transfer');
                        setError('');
                      }}
                      aria-pressed={selectedPaymentMethod === 'manual_bank_transfer'}
                      disabled={submitting || paystackSubmitting}
                    >
                      <Building2 size={24} />
                      <div>
                        <strong>Manual Bank Transfer</strong>
                        <p>
                          Place your order first, then transfer to the
                          Valuedam bank account and upload your receipt
                          for verification.
                        </p>
                      </div>
                      {selectedPaymentMethod ===
                        'manual_bank_transfer' && (
                        <CheckCircle2 size={19} />
                      )}
                    </button>
                  )}
                </div>
              )}

              {settings?.paystack_enabled &&
                settings?.paystack_mode === 'test' &&
                (paystackCardAvailable ||
                  paystackBankTransferAvailable) && (
                  <p className="store-checkout-summary-note">
                    Paystack is currently in test mode. Test transactions
                    will not collect real money.
                  </p>
                )}

              {selectedPaymentMethod === 'manual_bank_transfer' &&
                manualBankAvailable && (
                  <div className="store-checkout-bank-preview">
                    <p>
                      <strong>{settings.bank_name}</strong>
                    </p>
                    <p>{settings.bank_account_name}</p>

                    <div className="store-checkout-bank-row store-checkout-preview-account">
                      <div className="store-checkout-preview-account-details">
                        <span>Account number</span>
                        <strong>{settings.bank_account_number}</strong>
                      </div>

                      <button
                        type="button"
                        className="store-checkout-copy-button"
                        aria-label="Copy bank account number before checkout"
                        onClick={() =>
                          copyText(
                            settings.bank_account_number,
                            'Account number'
                          )
                        }
                      >
                        <Copy size={15} />
                        {copied === 'Account number'
                          ? 'Copied!'
                          : 'Copy account'}
                      </button>
                    </div>

                    {copied === 'Account number' && (
                      <p
                        className="store-checkout-copy-feedback"
                        role="status"
                      >
                        <CheckCircle2 size={15} />
                        Account number copied. You can paste it into your
                        banking app.
                      </p>
                    )}

                    <p className="store-checkout-summary-note">
                      Your order reference will be displayed after checkout.
                      Use that reference as your transfer narration.
                    </p>
                  </div>
                )}

              {selectedPaymentMethod.startsWith('paystack_') && (
                <div className="store-checkout-bank-preview">
                  <ShieldCheck size={18} />
                  <p>
                    Your order will be created first, and Valuedam will
                    automatically open the selected Paystack payment
                    checkout. Your order will only be marked as paid after
                    Paystack payment verification.
                  </p>
                </div>
              )}
            </section>

            {error && (
              <div className="store-checkout-error" role="alert">
                {error}
              </div>
            )}

            <button
              type="submit"
              className="store-checkout-primary-button store-checkout-submit"
              disabled={
                submitting ||
                paystackSubmitting ||
                settingsLoading ||
                fulfilmentLoading ||
                !hasAvailablePaymentMethod ||
                !selectedPaymentMethod ||
                Boolean(fulfilmentError) ||
                !dispatchLocation ||
                (form.delivery_method === 'delivery' &&
                  (
                    !deliveryZones.length ||
                    !selectedZone ||
                    !selectedRate ||
                    Boolean(deliveryRatesError)
                  )) ||
                (form.delivery_method === 'pickup' &&
                  !selectedPickupLocation)
              }
            >
              {submitting ? (
                <>
                  <LoaderCircle
                    size={18}
                    className="store-checkout-spinner"
                  />
                  Creating your order...
                </>
              ) : paystackSubmitting ? (
                <>
                  <LoaderCircle
                    size={18}
                    className="store-checkout-spinner"
                  />
                  Connecting to Paystack...
                </>
              ) : (
                <>
                  {selectedPaymentMethod.startsWith('paystack_')
                    ? 'Place order & continue to Paystack'
                    : 'Place order'}
                  {' · '}
                  {estimatedTotal === null
                    ? 'Delivery fee unavailable'
                    : formatNaira(estimatedTotal)}
                </>
              )}
            </button>

            <p className="store-checkout-secure-note">
              <ShieldCheck size={16} />
              Product prices, stock, dispatch origin and delivery fees are
              checked by the server when your order is placed.
            </p>
          </form>

          {/* ORDER SUMMARY */}
          <aside className="store-checkout-summary">
            <h2>Order summary</h2>
            <p className="store-checkout-summary-count">
              {cart.length} {cart.length === 1 ? 'item' : 'items'}
            </p>

            <div className="store-checkout-items">
              {cart.map((item) => (
                <div
                  className="store-checkout-item"
                  key={item.product_id}
                >
                  <div className="store-checkout-item-image">
                    {item.image_url ? (
                      <img
                        src={item.image_url}
                        alt={item.name || 'Product'}
                        onError={(event) => {
                          event.currentTarget.style.display = 'none';
                        }}
                      />
                    ) : (
                      <ShoppingBag size={22} />
                    )}
                  </div>

                  <div className="store-checkout-item-info">
                    <strong>{item.name || 'Store product'}</strong>
                    <span>Qty: {Number(item.quantity)}</span>
                  </div>

                  <strong className="store-checkout-item-price">
                    {formatNaira(
                      (Number(item.price) || 0) *
                        Number(item.quantity)
                    )}
                  </strong>
                </div>
              ))}
            </div>

            {dispatchLocation && (
              <div className="store-checkout-summary-note">
                <strong>Dispatch origin</strong>
                <p>{dispatchLocation.location_name}</p>
                <p>
                  {dispatchLocation.city}, {dispatchLocation.state}
                </p>
              </div>
            )}

            <div className="store-checkout-summary-line">
              <span>Estimated subtotal</span>
              <strong>{formatNaira(estimatedSubtotal)}</strong>
            </div>

            <div className="store-checkout-summary-line">
              <span>
                {form.delivery_method === 'pickup'
                  ? 'Pickup fee'
                  : 'Delivery fee'}
              </span>

              <strong>
                {estimatedDeliveryFee === null
                  ? 'Not configured'
                  : formatNaira(estimatedDeliveryFee)}
              </strong>
            </div>

            {form.delivery_method === 'delivery' && selectedZone && (
              <p className="store-checkout-summary-note">
                Delivery to {selectedZone.state}
              </p>
            )}

            {form.delivery_method === 'pickup' &&
              selectedPickupLocation && (
                <p className="store-checkout-summary-note">
                  Pickup at {selectedPickupLocation.location_name}
                </p>
              )}

            <div className="store-checkout-summary-line">
              <strong>Estimated total</strong>
              <strong>
                {estimatedTotal === null
                  ? 'Unavailable'
                  : formatNaira(estimatedTotal)}
              </strong>
            </div>

            <p className="store-checkout-summary-note">
              This is an estimate based on the current cart. The server
              independently checks product prices, stock, dispatch origin
              and the configured delivery rate before confirming your order.
            </p>
          </aside>
        </div>
      </main>

      <StoreFooter />
    </>
  );
}
