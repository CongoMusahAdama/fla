"use client";
import React, { useState, useEffect, useRef } from 'react';
import {
    LayoutDashboard, ShoppingBag, Heart, Bell, User,
    HelpCircle, LogOut, Package, Clock, CheckCircle2,
    Wallet, ChevronRight, MessageSquare, ShieldAlert,
    Search, Menu, X, ArrowRight, Star, ArrowLeft,
    Printer, FileText, Download, Check, Truck, Eye, EyeOff, Calendar, Mail
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useCart } from '@/context/CartContext';
import { useRouter } from 'next/navigation';
import Image from 'next/image';
import Link from 'next/link';
import Swal from 'sweetalert2';
import { escapeHtml } from '@/lib/escape-html';
import ProductCard from '@/components/ProductCard';
import { GHANA_REGIONS } from '@/lib/ghana-regions';
import {
    canShowOrderWhatsApp,
    getVendorPhoneFromOrder,
    buildCustomerToVendorMessage,
    buildDisputeWhatsAppMessage,
    openWhatsAppChat,
    promptMissingWhatsAppContact,
} from '@/lib/whatsapp';
import { getAdminReportMailtoUrl, getSupportMailtoUrl, getFlaReportEmail, getFlaSupportEmail } from '@/lib/support-contacts';
import { WhatsAppButton } from '@/components/WhatsAppButton';
import { getMultiCheckoutQueue, clearMultiCheckoutQueue } from '@/lib/cart-vendors';
import { getOrderEstimatedDelivery } from '@/lib/utils';
import { TableSearch } from '@/components/ui/TableSearch';
import { matchesTableSearch, customerOrderSearchValues } from '@/lib/table-search';
import { shrinkImageForUpload } from '@/lib/shrink-image';

type DashboardSection = 'home' | 'orders' | 'wishlist' | 'notifications' | 'profile' | 'help';

const reportBtnClass =
    'inline-flex items-center justify-center gap-1.5 font-black uppercase tracking-widest text-white bg-red-500 hover:bg-red-600 shadow-lg shadow-red-500/25 transition-all active:scale-[0.98] rounded-full';

function ReportToAdminLink({
    order,
    customerName,
    className = '',
}: {
    order: Parameters<typeof getAdminReportMailtoUrl>[0];
    customerName?: string;
    className?: string;
}) {
    return (
        <a
            href={getAdminReportMailtoUrl(order, customerName)}
            className={`${reportBtnClass} gap-1.5 px-4 py-2.5 text-[9px] ${className}`}
        >
            <Mail className="w-3.5 h-3.5" />
            Report
        </a>
    );
}

export default function CustomerDashboard() {
    const { user, token, logout, updateUser, isAuthenticated, isLoading } = useAuth();
    const { addToCart } = useCart();
    const router = useRouter();
    const [activeSection, setActiveSection] = useState<DashboardSection>('home');
    const [isSidebarOpen, setIsSidebarOpen] = useState(false);
    const [trackingOrder, setTrackingOrder] = useState<any>(null);
    const [orderFilter, setOrderFilter] = useState('All');
    const [tableSearch, setTableSearch] = useState('');
    const [selectedReceipt, setSelectedReceipt] = useState<any>(null);
    const [showLifetimeSpent, setShowLifetimeSpent] = useState(false);

    // Help Center States
    const [showDisputeForm, setShowDisputeForm] = useState(false);
    const [showLiveSupport, setShowLiveSupport] = useState(false);
    const [disputeStep, setDisputeStep] = useState(1);
    const [chatInput, setChatInput] = useState('');

    // Dispute Form States
    const [disputeOrderId, setDisputeOrderId] = useState('');
    const [disputeCategory, setDisputeCategory] = useState('Wrong Sizing');
    const [disputeDescription, setDisputeDescription] = useState('');
    const [isSubmittingDispute, setIsSubmittingDispute] = useState(false);

    const chatWithVendor = (order: any) => {
        const phone = getVendorPhoneFromOrder(order);
        if (!phone) {
            promptMissingWhatsAppContact('vendor');
            return;
        }
        openWhatsAppChat(phone, buildCustomerToVendorMessage(order, user?.name));
    };

    const renderVendorWhatsAppButton = (order: any, className = '') => {
        if (!canShowOrderWhatsApp(order)) return null;
        return (
            <WhatsAppButton
                phone={getVendorPhoneFromOrder(order)}
                message={buildCustomerToVendorMessage(order, user?.name)}
                label="WhatsApp"
                size="sm"
                className={className}
            />
        );
    };

    const reportToFlaAdmin = (order?: any) => {
        const target =
            order ||
            orders[0] || {
                _id: 'support',
                items: [{ name: 'General inquiry' }],
                vendorName: '—',
                status: '—',
            };
        const url = getAdminReportMailtoUrl(target, user?.name);
        window.location.href = url;
    };

    const handleSendMessage = () => {
        if (!chatInput.trim()) return;
        window.location.href = getSupportMailtoUrl(user?.name, chatInput);
        setChatInput('');
    };

    // Dashboard Data States
    const [dashboardData, setDashboardData] = useState<any>(null);
    const [orders, setOrders] = useState<any[]>([]);
    const [notifications, setNotifications] = useState<any[]>([]);
    const [disputes, setDisputes] = useState<any[]>([]);
    const [wishlist, setWishlist] = useState<any>(null);
    const [loading, setLoading] = useState(true);
    const [isUpdating, setIsUpdating] = useState(false);
    const [isUploadingImage, setIsUploadingImage] = useState(false);

    // Profile States
    const [profileName, setProfileName] = useState(user?.name || '');
    const [profileEmail, setProfileEmail] = useState(user?.email || '');
    const [profilePhone, setProfilePhone] = useState(user?.phone || '+233 24 000 0000');
    const [profileCity, setProfileCity] = useState(user?.location || 'Accra');
    const [profileRegion, setProfileRegion] = useState(user?.region || '');
    const [profileAddress, setProfileAddress] = useState('');
    const [profileImage, setProfileImage] = useState<string | null>(null);

    // Hydration check
    const [isHydrated, setIsHydrated] = useState(false);
    const multiCheckoutPrompted = useRef(false);

    useEffect(() => {
        setIsHydrated(true);
    }, []);

    const fetchDashboardData = React.useCallback(async () => {
        if (!user || !token) return;

        try {
            const apiBase = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api';

            const headers = {
                'Content-Type': 'application/json'
            };

            const fetchData = async (endpoint: string, setter: (data: any) => void) => {
                try {
                    const res = await fetch(`${apiBase}${endpoint}`, { 
                        headers: {
                            ...headers,
                            'Authorization': `Bearer ${token}`
                        }, 
                        credentials: 'include' 
                    });
                    if (res.ok) {
                        const data = await res.json();
                        setter(data);
                    } else if (res.status === 401) {
                        // Handle potential expired token
                        console.warn(`Unauthorized access to ${endpoint}`);
                    }
                } catch (err) {
                    console.error(`Fetch error for ${endpoint}:`, err);
                }
            };

            await Promise.all([
                fetchData('/dashboard/customer/stats', setDashboardData),
                fetchData('/orders/my-orders', (data) => setOrders(Array.isArray(data) ? data : data.orders || data.data || [])),
                fetchData('/wishlist/my-wishlist', setWishlist),
                fetchData('/notifications/my-notifications', (data) => setNotifications(Array.isArray(data) ? data : data.notifications || data.data || [])),
                fetchData('/support/my-disputes', (data) => setDisputes(Array.isArray(data) ? data : data.disputes || data.data || []))
            ]);

        } catch (error) {
            console.error('Error in fetchDashboardData:', error);
        } finally {
            setLoading(false);
        }
    }, [user, token]);

    useEffect(() => {
        if (user) {
            fetchDashboardData();
            // Sync profile states to ensure we don't show stale data
            setProfileName(user.name || '');
            setProfileEmail(user.email || '');
            setProfilePhone(user.phone || '');
            setProfileCity(user.location || '');
            setProfileRegion(user.region || '');
            setProfileAddress(user.address || '');
            setProfileImage(user.profileImage || null);
        }
    }, [user, fetchDashboardData]);

    useEffect(() => {
        if (!isHydrated || loading || !token || multiCheckoutPrompted.current) return;

        const queue = getMultiCheckoutQueue();
        if (!queue?.length) return;

        const runMultiCheckoutPrompt = async () => {
            const apiBase = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api';
            let list = orders;

            try {
                const res = await fetch(`${apiBase}/orders/my-orders`, {
                    headers: { Authorization: `Bearer ${token}` },
                    credentials: 'include',
                });
                if (res.ok) {
                    const data = await res.json();
                    list = Array.isArray(data) ? data : data.orders || data.data || [];
                    setOrders(list);
                }
            } catch {
                /* use cached orders */
            }

            const unpaid = queue.filter((id) => {
                const o = list.find((ord: { _id: string; isPaid?: boolean }) => ord._id === id);
                return o && !o.isPaid;
            });

            if (unpaid.length === 0) {
                clearMultiCheckoutQueue();
                return;
            }

            const nextOrder = list.find((o: { _id: string }) => o._id === unpaid[0]);
            if (!nextOrder) return;

            multiCheckoutPrompted.current = true;
            const paidSoFar = queue.length - unpaid.length;
            const vendorLabel = nextOrder.vendorName || 'the next studio';

            window.history.replaceState({}, '', window.location.pathname);

            const result = await Swal.fire({
                title: paidSoFar > 0 ? `PAYMENT ${paidSoFar + 1} OF ${queue.length}` : 'COMPLETE CHECKOUT',
                html: `
                    <p class="text-sm text-slate-600 mb-3">
                        ${paidSoFar > 0 ? 'Great — that payment went through.' : 'Your bag has multiple studios.'}
                        Complete payment for <strong>${escapeHtml(vendorLabel)}</strong> (GH₵ ${escapeHtml(Number(nextOrder.totalAmount || 0).toLocaleString())}).
                    </p>
                    <p class="text-xs text-slate-500">Each vendor receives their own order and SMS after you pay.</p>
                `,
                icon: 'info',
                showCancelButton: true,
                confirmButtonText: 'PAY NOW',
                cancelButtonText: 'PAY LATER',
                confirmButtonColor: '#0f172a',
                customClass: { popup: 'rounded-[32px]' },
            });

            if (result.isConfirmed) {
                handlePayNow(nextOrder._id, nextOrder.totalAmount);
            }
        };

        const timer = setTimeout(runMultiCheckoutPrompt, 800);
        return () => clearTimeout(timer);
    }, [isHydrated, loading, token, orders]);

    useEffect(() => {
        if (!isHydrated || !token) return;
        if (typeof window === 'undefined') return;

        const params = new URLSearchParams(window.location.search);
        const orderId = params.get('order_id');
        const reference = params.get('reference') || params.get('trxref');
        if (!orderId || !reference) return;

        const verifyKey = `fla_order_verify_${reference}`;
        if (sessionStorage.getItem(verifyKey)) return;
        sessionStorage.setItem(verifyKey, '1');

        const api = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api';
        (async () => {
            try {
                await fetch(`${api}/payments/order/verify`, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        Authorization: `Bearer ${token}`,
                    },
                    credentials: 'include',
                    body: JSON.stringify({ reference, orderId }),
                });
            } catch {
                /* webhook may still catch up */
            } finally {
                fetchDashboardData();
            }
        })();
    }, [isHydrated, token, fetchDashboardData]);

    useEffect(() => {
        if (!isHydrated || loading || !orders.length) return;

        const queue = getMultiCheckoutQueue();
        if (queue?.length) {
            const stillUnpaid = queue.some((id) => {
                const o = orders.find((ord: { _id: string; isPaid?: boolean }) => ord._id === id);
                return o && !o.isPaid;
            });
            if (stillUnpaid) return;
        }

        const params = new URLSearchParams(window.location.search);
        const orderId = params.get('order_id');
        if (!orderId) return;

        const storageKey = `fla_wa_prompt_${orderId}`;
        if (sessionStorage.getItem(storageKey)) {
            window.history.replaceState({}, '', window.location.pathname);
            return;
        }

        const order = orders.find((o: any) => o._id === orderId);
        sessionStorage.setItem(storageKey, '1');
        window.history.replaceState({}, '', window.location.pathname);

        if (!order || !canShowOrderWhatsApp(order)) return;

        const shopName = order.vendorName || 'your vendor';
        Swal.fire({
            title: `Message ${escapeHtml(shopName)}?`,
            text: 'Open WhatsApp to coordinate delivery and order details with your vendor.',
            icon: 'question',
            showCancelButton: true,
            confirmButtonText: 'OPEN WHATSAPP',
            cancelButtonText: 'LATER',
            confirmButtonColor: '#25D366',
            cancelButtonColor: '#F1F5F9',
            buttonsStyling: false,
            customClass: {
                popup: 'rounded-[32px]',
                confirmButton: 'bg-[#25D366] text-white px-8 py-3 rounded-full text-[10px] font-black uppercase tracking-widest mx-2',
                cancelButton: 'bg-slate-100 text-slate-500 px-8 py-3 rounded-full text-[10px] font-black uppercase tracking-widest mx-2',
            },
        }).then((result) => {
            if (result.isConfirmed) chatWithVendor(order);
        });
    }, [isHydrated, loading, orders, user?.name]);

    // Redirect if not authenticated once loading is done
    useEffect(() => {
        if (!isLoading && isAuthenticated) {
            if (user?.role === 'vendor') {
                router.push('/vendor');
                return;
            }
            if (user?.role === 'admin') {
                router.push('/admin');
                return;
            }
            if (user?.role === 'referee') {
                router.push('/referee/dashboard');
                return;
            }
        }

        if (!isLoading && !isAuthenticated && isHydrated) {
            router.push('/auth?role=customer&redirect=' + encodeURIComponent(window.location.pathname));
        }
    }, [isAuthenticated, isLoading, router, isHydrated, user]);

    const filteredOrders = React.useMemo(() => {
        if (!Array.isArray(orders)) return [];
        return orders.filter((order) => {
            let statusMatch = true;
            if (orderFilter === 'In delivery') statusMatch = !['delivered', 'completed', 'cancelled'].includes(order.status);
            else if (orderFilter === 'Completed') statusMatch = ['delivered', 'completed'].includes(order.status);
            else if (orderFilter === 'Cancelled') statusMatch = order.status === 'cancelled';
            if (!statusMatch) return false;
            return matchesTableSearch(tableSearch, ...customerOrderSearchValues(order));
        });
    }, [orders, orderFilter, tableSearch]);

    const filteredWishlistItems = React.useMemo(() => {
        const items = wishlist?.items || [];
        if (!tableSearch.trim()) return items;
        return items.filter((item: { productId?: { name?: string; vendorName?: string; category?: string } }) =>
            matchesTableSearch(
                tableSearch,
                item.productId?.name,
                item.productId?.vendorName,
                item.productId?.category,
            ),
        );
    }, [wishlist, tableSearch]);

    const filteredNotifications = React.useMemo(() => {
        if (!tableSearch.trim()) return notifications;
        return notifications.filter((n) =>
            matchesTableSearch(tableSearch, n.title, n.message, n.status),
        );
    }, [notifications, tableSearch]);

    const filteredDisputes = React.useMemo(() => {
        if (!tableSearch.trim()) return disputes;
        return disputes.filter((d) =>
            matchesTableSearch(tableSearch, d.orderId, d.category, d.description, d.status),
        );
    }, [disputes, tableSearch]);

    React.useEffect(() => {
        setTableSearch('');
    }, [activeSection]);

    const getImageUrl = (url: string | undefined | null) => {
        if (!url || url === '/product-1.jpg') return '/product-1.jpg';
        if (url.startsWith('http') || url.startsWith('data:') || url.startsWith('blob:')) return url;

        const apiBase = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api';
        const baseUrl = apiBase.replace(/\/api\/?$/, '');

        if (url.startsWith('/uploads/')) return `${baseUrl}${url}`;
        if (url.startsWith('uploads/')) return `${baseUrl}/${url}`;
        if (url.startsWith('/')) return url;

        return `${baseUrl}/uploads/${url}`;
    };


    const fileInputRef = React.useRef<HTMLInputElement>(null);

    const handleImageChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;

        if (file.size > 2 * 1024 * 1024) {
            Swal.fire({
                icon: 'error',
                title: 'FILE TOO LARGE',
                text: 'Profile photo must be 2MB or less.',
                customClass: { popup: 'rounded-[32px]' },
            });
            e.target.value = '';
            return;
        }

        if (!token) {
            Swal.fire({
                icon: 'warning',
                title: 'SESSION EXPIRED',
                text: 'Please sign in again to update your photo.',
                customClass: { popup: 'rounded-[32px]' },
            });
            return;
        }

        setIsUploadingImage(true);
        try {
            const api = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api';
            const formData = new FormData();
            formData.append('file', await shrinkImageForUpload(file));
            const res = await fetch(`${api}/upload`, {
                method: 'POST',
                headers: { Authorization: `Bearer ${token}` },
                credentials: 'include',
                body: formData,
            });

            if (!res.ok) {
                const errData = await res.json().catch(() => ({}));
                throw new Error(errData.message || 'Could not upload profile photo');
            }

            const data = await res.json();
            setProfileImage(data.url);
        } catch (error: any) {
            Swal.fire({
                icon: 'error',
                title: 'UPLOAD FAILED',
                text: error.message || 'Could not upload profile photo.',
                customClass: { popup: 'rounded-[32px]' },
            });
        } finally {
            setIsUploadingImage(false);
            e.target.value = '';
        }
    };

    const handleUpdateProfile = async () => {
        if (!token) {
            Swal.fire({
                icon: 'warning',
                title: 'SESSION EXPIRED',
                text: 'Please sign in again to save your profile.',
                customClass: { popup: 'rounded-[32px]' },
            });
            return;
        }

        if (profileImage?.startsWith('data:')) {
            Swal.fire({
                icon: 'info',
                title: 'PHOTO STILL UPLOADING',
                text: 'Wait for your profile photo to finish uploading, then save again.',
                customClass: { popup: 'rounded-[32px]' },
            });
            return;
        }

        setIsUpdating(true);
        try {
            const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api'}/auth/profile`, {
                method: 'PATCH',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                },
                credentials: 'include',
                body: JSON.stringify({
                    name: profileName,
                    phone: profilePhone,
                    location: profileCity,
                    region: profileRegion,
                    address: profileAddress,
                    profileImage: profileImage || undefined,
                })
            });

            if (!response.ok) {
                const errorData = await response.json().catch(() => ({}));
                const msg = Array.isArray(errorData.message)
                    ? errorData.message.join(', ')
                    : errorData.message;
                throw new Error(msg || 'Failed to update profile');
            }

            const updatedUser = await response.json();

            updateUser({
                name: updatedUser.name,
                email: updatedUser.email,
                phone: updatedUser.phone,
                location: updatedUser.location,
                region: updatedUser.region,
                address: updatedUser.address,
                profileImage: updatedUser.profileImage
            });

            Swal.fire({
                icon: 'success',
                title: 'PROFILE UPDATED',
                text: 'Your information has been successfully saved to our database.',
                confirmButtonText: 'EXCELLENT',
                buttonsStyling: false,
                customClass: {
                    popup: 'rounded-[32px] border-none shadow-2xl p-10 bg-white',
                    title: 'text-2xl font-black text-slate-900 tracking-tighter uppercase mb-2',
                    htmlContainer: 'text-slate-500 font-medium text-sm mb-6',
                    confirmButton: 'bg-slate-900 text-white rounded-full px-10 py-4 text-[11px] font-black uppercase tracking-widest hover:bg-slate-800 transition-all'
                }
            });
        } catch (error: any) {
            console.error('Profile update error:', error);
            Swal.fire({
                icon: 'error',
                title: 'UPDATE FAILED',
                text: error.message || 'An error occurred while saving your changes.',
                confirmButtonText: 'TRY AGAIN',
                buttonsStyling: false,
                customClass: {
                    popup: 'rounded-[32px] border-none shadow-2xl p-10 bg-white',
                    title: 'text-2xl font-black text-slate-900 tracking-tighter uppercase mb-2',
                    htmlContainer: 'text-slate-500 font-medium text-sm mb-6',
                    confirmButton: 'bg-slate-900 text-white rounded-full px-10 py-4 text-[11px] font-black uppercase tracking-widest hover:bg-slate-800 transition-all'
                }
            });
        } finally {
            setIsUpdating(false);
        }
    };



    const handleLogout = () => {
        Swal.fire({
            title: 'SAD TO SEE YOU GO! 👋',
            text: "Are you sure you want to end your fashion session?",
            icon: 'info',
            iconColor: '#0F172A',
            showCancelButton: true,
            confirmButtonColor: '#0F172A',
            cancelButtonColor: '#F1F5F9',
            confirmButtonText: 'Sign Out',
            cancelButtonText: 'Stay Logged In',
            buttonsStyling: false,
            customClass: {
                popup: 'rounded-[32px] border-none shadow-2xl p-8 md:p-12 bg-white',
                title: 'text-2xl font-black text-slate-900 tracking-tighter uppercase mb-2',
                htmlContainer: 'text-slate-500 font-medium text-sm mb-8',
                confirmButton: 'bg-slate-900 text-white rounded-full px-8 py-4 text-[11px] font-black uppercase tracking-widest hover:bg-slate-800 transition-all mx-2',
                cancelButton: 'bg-slate-100 text-slate-500 rounded-full px-8 py-4 text-[11px] font-black uppercase tracking-widest hover:bg-slate-200 transition-all mx-2'
            }
        }).then((result) => {
            if (result.isConfirmed) {
                logout();
                router.push('/');
            }
        });
    };

    const handleSubmitDispute = async () => {
        if (!disputeOrderId || !disputeDescription) {
            Swal.fire({
                icon: 'error',
                title: 'FIELDS REQUIRED',
                text: 'Please select an order and describe the issue.',
                confirmButtonText: 'OK',
                buttonsStyling: false,
                customClass: {
                    popup: 'rounded-[32px] border-none shadow-2xl p-10 bg-white',
                    title: 'text-2xl font-black text-slate-900 tracking-tighter uppercase mb-2',
                    confirmButton: 'bg-slate-900 text-white rounded-full px-8 py-3 text-[11px] font-black uppercase tracking-widest'
                }
            });
            return;
        }

        setIsSubmittingDispute(true);
        try {
            // Find the order to get the vendorId
            const order = orders.find(o => o._id === disputeOrderId);
            
            const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api'}/support/dispute`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                },
                credentials: 'include',
                body: JSON.stringify({
                    orderId: disputeOrderId,
                    vendorId: order?.vendorId,
                    category: disputeCategory,
                    description: disputeDescription
                })
            });

            if (!response.ok) throw new Error('Failed to submit dispute');

            Swal.fire({
                icon: 'success',
                title: 'DISPUTE SUBMITTED',
                text: 'Your dispute has been recorded in the ledger. You can now chat with the vendor and admin in the Dispute Center.',
                confirmButtonText: 'OPEN LEDGER',
                buttonsStyling: false,
                customClass: {
                    popup: 'rounded-[32px] border-none shadow-2xl p-10 bg-white',
                    title: 'text-2xl font-black text-slate-900 tracking-tighter uppercase mb-2',
                    htmlContainer: 'text-slate-500 font-medium text-sm mb-6',
                    confirmButton: 'bg-slate-900 text-white rounded-full px-10 py-4 text-[11px] font-black uppercase tracking-widest hover:bg-slate-800 transition-all'
                }
            }).then(() => {
                setActiveSection('help'); // Or a new 'disputes' section
            });
            setShowDisputeForm(false);
            setDisputeDescription('');
        } catch (error: any) {
            Swal.fire({
                icon: 'error',
                title: 'SUBMISSION FAILED',
                text: error.message,
                confirmButtonText: 'OK',
                buttonsStyling: false,
                customClass: {
                    popup: 'rounded-[32px] border-none shadow-2xl p-10 bg-white',
                    title: 'text-2xl font-black text-slate-900 tracking-tighter uppercase mb-2',
                    confirmButton: 'bg-slate-900 text-white rounded-full px-8 py-3 text-[11px] font-black uppercase tracking-widest'
                }
            });
        } finally {
            setIsSubmittingDispute(false);
        }
    };

    const handlePayNow = async (orderId: string, amount: number) => {
        try {
            Swal.fire({
                title: 'PREPARING PAYMENT...',
                didOpen: () => { Swal.showLoading(); }
            });

            const apiBase = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api';

            // We need to re-initialize payment for this order if it was already created but not paid.
            // Or we can fetch the existing payment link if the backend supports it.
            // For now, let's assume the backend will return a new payment link when requested.
            const res = await fetch(`${apiBase}/orders/${orderId}/initialize-payment`, {
                method: 'POST',
                headers: { 'Authorization': `Bearer ${token}` },
                credentials: 'include'
            });

            if (!res.ok) throw new Error('Could not initialize payment');
            const { paymentLink } = await res.json();

            // Redirect to Paystack
            window.location.href = paymentLink;
        } catch (error: any) {
            Swal.fire('ERROR', escapeHtml(error.message), 'error');
        }
    };

    const sidebarItems = [
        { id: 'home', label: 'Dashboard', icon: LayoutDashboard },
        { id: 'orders', label: 'My Orders', icon: ShoppingBag },
        { id: 'wishlist', label: 'Wishlist', icon: Heart },
        { id: 'notifications', label: 'Notifications', icon: Bell },
        { id: 'profile', label: 'Profile', icon: User },
        { id: 'help', label: 'Help Center', icon: HelpCircle },
    ];

    const statsList = [

        {
            label: 'Active Orders',
            value: dashboardData?.activeOrders || '0',
            icon: Package,
            color: 'text-emerald-600',
            bg: 'bg-emerald-50',
            border: 'border-emerald-100'
        },
    ];

    const renderContent = () => {
        switch (activeSection) {
            case 'home':
                return (
                    <div className="space-y-8 animate-in fade-in duration-500">
                        {/* Welcome Header */}
                        <div>
                            <h1 className="text-2xl md:text-3xl font-black text-slate-900">Hi, {user?.name?.split(' ')[0] || 'Member'} 👋</h1>
                            <p className="text-slate-500 text-sm mt-1">Here's what's happening with your orders today.</p>
                        </div>

                        {/* Stats Grid */}
                        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                            {statsList.map((stat, i) => (
                                <div
                                    key={i}
                                    className={`p-5 rounded-[24px] border ${stat.border} shadow-sm group overflow-hidden relative text-left w-full`}
                                >
                                    <div className="absolute -right-2 -top-2 w-16 h-16 bg-white/10 rounded-full blur-2xl group-hover:scale-150 transition-transform" />
                                    <div className={`w-10 h-10 ${stat.bg} ${stat.color} rounded-xl flex items-center justify-center mb-4 relative z-10 group-hover:scale-110 transition-transform`}>
                                        <stat.icon className="w-5 h-5" />
                                    </div>
                                    <div className="relative z-10">
                                        <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">{stat.label}</p>
                                        <p className="text-xl font-black text-slate-900 mt-1">{stat.value}</p>
                                    </div>
                                </div>
                            ))}

                            {/* Spending — daily figure in plain sight; lifetime hidden until revealed */}
                            <div className="p-5 rounded-[24px] border border-slate-100 shadow-sm group overflow-hidden relative text-left w-full">
                                <div className="absolute -right-2 -top-2 w-16 h-16 bg-white/10 rounded-full blur-2xl group-hover:scale-150 transition-transform" />
                                <div className="w-10 h-10 bg-slate-50 text-slate-600 rounded-xl flex items-center justify-center mb-4 relative z-10 group-hover:scale-110 transition-transform">
                                    <Calendar className="w-5 h-5" />
                                </div>
                                <div className="relative z-10">
                                    <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Spent Today</p>
                                    <p className="text-xl font-black text-slate-900 mt-1">GH₵ {Number(dashboardData?.todaySpent || 0).toLocaleString()}</p>
                                    <button
                                        type="button"
                                        onClick={() => setShowLifetimeSpent((v) => !v)}
                                        className="mt-2 inline-flex items-center gap-1.5 text-[9px] font-black uppercase tracking-widest text-slate-400 hover:text-slate-700 transition-colors"
                                    >
                                        {showLifetimeSpent ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                                        {showLifetimeSpent
                                            ? `Lifetime: GH₵ ${Number(dashboardData?.totalSpent || 0).toLocaleString()}`
                                            : 'Show total'}
                                    </button>
                                </div>
                            </div>
                        </div>

                        {/* Logistics Attention Banner (Removed as delivery fees are paid off-platform) */}

                        {/* Recent Activity & Quick Links */}
                        <div className="grid lg:grid-cols-4 gap-8">
                            <div className="lg:col-span-3 space-y-6">
                                <div className="flex items-center justify-between">
                                    <h2 className="text-lg font-black text-slate-900">Recent Orders</h2>
                                    <button onClick={() => setActiveSection('orders')} className="text-xs font-bold text-slate-400 hover:text-slate-900 flex items-center gap-1 transition-colors">
                                        View All <ChevronRight className="w-3 h-3" />
                                    </button>
                                </div>
                                <div className="bg-white rounded-[32px] border border-slate-100 shadow-sm overflow-hidden">
                                    {orders.length > 0 ? (
                                        orders.slice(0, 5).map((order, i) => (
                                            <div key={i} className={`p-4 md:p-5 flex flex-col sm:flex-row sm:items-center gap-4 ${i !== Math.min(orders.length, 5) - 1 ? 'border-b border-slate-50' : ''}`}>
                                                <div className="flex items-start gap-4 flex-1">
                                                    <div className="relative w-16 h-20 bg-slate-50 rounded-xl overflow-hidden flex-shrink-0 border border-slate-100">
                                                        <Image
                                                            src={getImageUrl(order.items[0]?.image || '/product-1.jpg')}
                                                            alt={order.items[0]?.name || 'Product'}
                                                            fill
                                                            unoptimized={true}
                                                            className="object-cover"

                                                            onError={(e) => {
                                                                const target = e.target as HTMLImageElement;
                                                                target.src = '/product-1.jpg';
                                                            }}
                                                        />
                                                    </div>
                                                    <div className="min-w-0 flex-1">
                                                        <div className="flex justify-between items-start">
                                                            <div>
                                                                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-tighter">#ORD-{order._id.slice(-6).toUpperCase()}</p>
                                                                <h3 className="font-bold text-slate-900 truncate pr-2 text-sm md:text-base">{order.items[0]?.name || 'Multiple Items'}</h3>
                                                            </div>
                                                            <span className={`flex-shrink-0 px-2.5 py-1 rounded-full text-[9px] font-black uppercase tracking-widest sm:hidden ${['delivered', 'cancelled'].includes(order.status) ? 'bg-emerald-50 text-emerald-600' : 'bg-blue-50 text-blue-600'
                                                                }`}>
                                                                {order.status}
                                                            </span>
                                                        </div>
                                                        <p className="text-xs text-slate-500 mt-0.5">{order.vendorName || 'FLA Studio'}</p>
                                                        {order.pickupPoint && (
                                                            <div className="mt-1">
                                                                <span className="text-[8px] font-black text-slate-400 uppercase tracking-widest block mb-0.5">Collect At:</span>
                                                                <span className="text-[9px] font-black text-brand-black bg-brand-lemon px-2 py-0.5 rounded-md border border-brand-lemon/20 inline-block uppercase">{order.pickupPoint}</span>
                                                            </div>
                                                        )}
                                                        <p className="font-sans font-black text-slate-900 mt-2 sm:hidden">GH₵ {order.totalAmount}</p>
                                                    </div>
                                                </div>

                                                <div className="flex items-center justify-between sm:flex-col sm:items-end gap-3 sm:gap-2 pl-20 sm:pl-0 -mt-2 sm:mt-0">
                                                    <div className="hidden sm:block text-right">
                                                        <span className={`inline-block px-3 py-1 rounded-full text-[9px] font-black uppercase tracking-widest mb-1 ${['delivered', 'cancelled'].includes(order.status) ? 'bg-emerald-50 text-emerald-600' : 'bg-blue-50 text-blue-600'
                                                            }`}>
                                                            {order.status}
                                                        </span>
                                                        <p className="font-sans font-black text-slate-900">GH₵ {order.totalAmount}</p>
                                                    </div>

                                                    <div className="flex items-center gap-3">
                                                        {/* Removed WhatsApp button to utilize space for 'Satisfied' button in core order list */}
                                                    </div>
                                                </div>
                                            </div>
                                        ))
                                    ) : (
                                        <div className="p-12 text-center">
                                            <ShoppingBag className="w-12 h-12 text-slate-200 mx-auto mb-4" />
                                            <p className="text-slate-500 font-medium">No orders found yet.</p>
                                            <Link href="/" className="text-sm font-black text-slate-900 underline mt-2 inline-block">Start Shopping</Link>
                                        </div>
                                    )}
                                </div>
                            </div>

                            <div className="space-y-6">
                                <h2 className="text-lg font-black text-slate-900">Track & Help</h2>
                                <div className="space-y-3">
                                    <div className="bg-slate-900 p-6 rounded-[32px] text-white shadow-xl shadow-slate-900/10">
                                        <MessageSquare className="w-6 h-6 text-brand-lemon mb-4" />
                                        <h3 className="font-bold mb-1">Need Assistance?</h3>
                                        <p className="text-slate-400 text-xs leading-relaxed mb-4">Report an order issue to FLA admin on WhatsApp — fastest way to resolve.</p>
                                        <button
                                            type="button"
                                            onClick={() => reportToFlaAdmin()}
                                            className="w-full py-3 bg-[#25D366] text-white rounded-full text-xs font-bold hover:bg-[#20BD5A] transition-all"
                                        >
                                            Report on WhatsApp
                                        </button>
                                    </div>
                                    <div className="bg-white p-6 rounded-[32px] border border-slate-100 shadow-sm">
                                        <ShieldAlert className="w-6 h-6 text-slate-900 mb-4" />
                                        <h3 className="font-bold mb-1 text-slate-900">Wallet Overview</h3>
                                        <p className="text-slate-500 text-xs leading-relaxed mb-4">Your payments are secured via split settlement until you confirm delivery.</p>
                                        <button className="text-xs font-bold text-slate-900 underline">View Settlement Policy</button>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                );
            case 'orders':
                return (
                    <div className="space-y-6 md:space-y-8 animate-in fade-in duration-500 pt-2 md:pt-0">
                        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 md:gap-0">
                            <div>
                                <h1 className="text-2xl font-black text-slate-900 uppercase tracking-tighter">My Orders</h1>
                                <p className="text-slate-500 text-sm mt-1">Manage and track your fashion orders.</p>
                            </div>
                            <div className="flex bg-slate-100 p-1 rounded-full overflow-x-auto no-scrollbar max-w-full self-start md:self-auto">
                                {['All', 'In delivery', 'Completed', 'Cancelled'].map(f => (
                                    <button
                                        key={f}
                                        onClick={() => setOrderFilter(f)}
                                        className={`px-6 md:px-8 py-2.5 rounded-full text-[10px] font-black uppercase tracking-widest transition-all whitespace-nowrap ${orderFilter === f
                                            ? 'bg-white text-slate-900 shadow-md scale-105'
                                            : 'text-slate-400 hover:text-slate-600'
                                            }`}
                                    >
                                        {f}
                                    </button>
                                ))}
                            </div>
                        </div>

                        <TableSearch
                            value={tableSearch}
                            onChange={setTableSearch}
                            placeholder="Search orders by product, vendor, status, ref..."
                            className="md:hidden"
                        />

                        <div className="bg-white rounded-[40px] border border-slate-100 shadow-sm overflow-hidden">
                            {/* Mobile Card View */}
                            <div className="md:hidden">
                                {filteredOrders.length === 0 ? (
                                    <div className="p-10 text-center text-slate-400 font-bold text-sm">
                                        {orders.length > 0 ? 'No orders match your search.' : 'No orders found.'}
                                    </div>
                                ) : filteredOrders.map((order) => (
                                    <div key={order._id} className="p-5 border-b border-slate-50 last:border-none">
                                        <div className="flex gap-4 mb-4">
                                            <div className="relative w-24 h-28 bg-slate-50 rounded-2xl overflow-hidden flex-shrink-0 border border-slate-100">
                                                <Image
                                                    src={getImageUrl(order.items[0]?.image)}
                                                    alt={order.items[0]?.name || 'Product'}
                                                    fill
                                                    unoptimized={true}
                                                    className="object-cover"
                                                    onError={(e) => {
                                                        const target = e.target as HTMLImageElement;
                                                        target.src = '/product-1.jpg';
                                                    }}
                                                />
                                            </div>
                                            <div className="flex-1 min-w-0">
                                                <div className="flex justify-between items-start mb-1">
                                                    <p className="text-[10px] font-black text-slate-400 uppercase">#ORD-{order._id.slice(-6).toUpperCase()}</p>
                                                    <span className={`px-2.5 py-1 rounded-full text-[9px] font-black uppercase tracking-widest ${['delivered', 'cancelled'].includes(order.status) ? 'bg-emerald-50 text-emerald-600' : 'bg-blue-50 text-blue-600'
                                                        }`}>
                                                        {order.status}
                                                    </span>
                                                </div>
                                                <h3 className="font-bold text-slate-900 text-sm mb-1 line-clamp-2">{order.items[0]?.name || 'Multiple Items'}</h3>
                                                <p className="text-xs text-slate-500 font-medium">{order.vendorName || 'FLA Vendor'}</p>
                                                {/* Delivery info placeholder if needed */}
                                                <p className="font-sans font-black text-slate-900 mt-2">GH₵ {order.totalAmount}</p>
                                            </div>
                                        </div>
                                        <div className={`grid grid-cols-2 gap-3 transition-all duration-500`}>

                                            {/* First Mile payment removed as per requirements */}
                                            {order.paymentProof && !order.isPaid && (
                                                <div className="col-span-2 py-2 bg-slate-50 border border-slate-100 rounded-xl text-center mb-1">
                                                    <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest italic">Verification Pending</span>
                                                </div>
                                            )}
                                            <button
                                                onClick={() => setTrackingOrder(order)}
                                                className="py-3 bg-slate-900 text-white rounded-full text-[10px] font-bold uppercase tracking-widest hover:bg-slate-800 transition-all active:scale-95 text-center"
                                            >
                                                Track
                                            </button>
                                            {renderVendorWhatsAppButton(order, 'py-3 flex-1')}
                                            <button
                                                onClick={() => setSelectedReceipt(order)}
                                                className="py-3 bg-slate-100 text-slate-900 rounded-full text-[10px] font-bold uppercase tracking-widest hover:bg-slate-200 transition-all active:scale-95 text-center flex items-center justify-center gap-1.5"
                                            >
                                                <FileText className="w-3 h-3" /> Receipt
                                            </button>
                                            {disputes.some(d => d.orderId === order._id || d.order?._id === order._id || d.order === order._id) ? (
                                                <div className="flex flex-col sm:flex-row gap-2 w-full sm:w-auto">
                                                    <WhatsAppButton
                                                        phone={getVendorPhoneFromOrder(order)}
                                                        message={buildDisputeWhatsAppMessage({
                                                            orderRef: order._id.slice(-6).toUpperCase(),
                                                            category: disputes.find(d => d.orderId === order._id)?.category,
                                                            senderName: user?.name,
                                                            talkingTo: 'vendor',
                                                        })}
                                                        label="WhatsApp"
                                                        size="sm"
                                                        className="flex-1 py-3"
                                                    />
                                                    <Link
                                                        href={`/dispute/find?orderId=${order._id}`}
                                                        className="py-3 px-4 bg-slate-900 text-white rounded-full text-[10px] font-bold uppercase tracking-widest hover:bg-slate-800 transition-all active:scale-95 text-center flex items-center justify-center flex-1"
                                                    >
                                                        Dispute Center
                                                    </Link>
                                                </div>
                                            ) : (
                                                <div className="flex flex-col sm:flex-row gap-2 w-full sm:w-auto">
                                                    <ReportToAdminLink
                                                        order={order}
                                                        customerName={user?.name}
                                                        className="flex-1 py-3"
                                                    />
                                                </div>
                                            )}
                                            <div className="flex gap-3">

                                                {order.status === 'shipped' && (
                                                    <button
                                                        onClick={async () => {
                                                            const result = await Swal.fire({
                                                                title: 'Received Package?',
                                                                text: "Have you received your package from the courier? This will update your order status to Delivered.",
                                                                icon: 'info',
                                                                showCancelButton: true,
                                                                confirmButtonColor: '#0F172A',
                                                                confirmButtonText: 'Yes, Received'
                                                            });

                                                            if (result.isConfirmed) {
                                                                try {
                                                                    const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api'}/orders/${order._id}/confirm-receipt`, {
                                                                        method: 'POST',
                                                                        credentials: 'include'
                                                                    });

                                                                    if (!response.ok) throw new Error('Failed to confirm receipt');

                                                                    // Update local state
                                                                    setOrders(prev => prev.map(o => o._id === order._id ? { ...o, status: 'delivered' } : o));

                                                                    Swal.fire('Updated!', 'Order marked as Delivered. Please let us know if you are satisfied with the items.', 'success');
                                                                } catch (error: any) {
                                                                    Swal.fire('Error', escapeHtml(error.message), 'error');
                                                                }
                                                            }
                                                        }}
                                                        className="flex-1 py-3 bg-slate-900 text-white rounded-full text-[10px] font-bold uppercase tracking-widest hover:bg-slate-800 transition-all text-center shadow-md shadow-slate-200"
                                                    >
                                                        Confirm Receipt
                                                    </button>
                                                )}


                                            </div>
                                        </div>
                                    </div>
                                ))}
                            </div>

                            {/* Desktop Table View */}
                            <div className="overflow-x-auto hidden md:block">
                                <table className="w-full text-left">
                                    <thead>
                                        <tr className="border-b border-slate-50">
                                            <th className="px-8 py-5 text-[10px] font-black text-slate-400 uppercase tracking-widest">Product</th>
                                            <th className="px-8 py-5 text-[10px] font-black text-slate-400 uppercase tracking-widest">Status</th>
                                            <th className="px-8 py-5 text-[10px] font-black text-slate-400 uppercase tracking-widest">Vendor</th>
                                            <th className="px-8 py-5 text-[10px] font-black text-slate-400 uppercase tracking-widest">Price</th>
                                            <th className="px-8 py-5 text-[10px] font-black text-slate-400 uppercase tracking-widest text-right">Action</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-50">
                                        {filteredOrders.length === 0 ? (
                                            <tr>
                                                <td colSpan={5} className="px-8 py-16 text-center text-slate-400 font-bold text-sm">
                                                    {orders.length > 0 ? 'No orders match your search.' : 'No orders found.'}
                                                </td>
                                            </tr>
                                        ) : filteredOrders.map((order) => (
                                            <tr key={order._id} className="group hover:bg-slate-50/50 transition-colors">
                                                <td className="px-8 py-6">
                                                    <div className="flex items-center gap-4">
                                                        <div className="relative w-12 h-14 bg-slate-50 rounded-lg overflow-hidden flex-shrink-0">
                                                            <Image
                                                                src={getImageUrl(order.items[0]?.image)}
                                                                alt={order.items[0]?.name || 'Product'}
                                                                fill
                                                                unoptimized={true}
                                                                className="object-cover"
                                                                onError={(e) => {
                                                                    const target = e.target as HTMLImageElement;
                                                                    target.src = '/product-1.jpg';
                                                                }}
                                                            />
                                                        </div>
                                                        <div>
                                                            <p className="text-[9px] font-bold text-slate-400 uppercase mb-0.5">#ORD-{order._id.slice(-6).toUpperCase()}</p>
                                                            <p className="font-bold text-slate-900 text-sm">{order.items[0]?.name || 'Multiple Items'}</p>
                                                        </div>
                                                    </div>
                                                </td>
                                                <td className="px-8 py-6">
                                                    <span className={`px-3 py-1 rounded-full text-[9px] font-black uppercase tracking-widest ${['delivered', 'cancelled'].includes(order.status) ? 'bg-emerald-50 text-emerald-600' : 'bg-blue-50 text-blue-600'
                                                        }`}>
                                                        {order.status}
                                                    </span>
                                                </td>
                                                <td className="px-8 py-6 text-sm text-slate-600 font-bold">
                                                    {order.vendorName || 'FLA Vendor'}
                                                    {order.pickupPoint && (
                                                        <div className="mt-1">
                                                            <span className="text-[9px] font-black text-brand-black bg-brand-lemon px-2 py-0.5 rounded-md border border-brand-lemon/20 inline-block uppercase">POINT: {order.pickupPoint}</span>
                                                        </div>
                                                    )}
                                                    {/* Desktop delivery info removed */}
                                                </td>
                                                <td className="px-8 py-6 font-sans font-black text-slate-900">GH₵ {order.totalAmount}</td>
                                                <td className={`px-8 py-6 text-right flex items-center justify-end gap-2 transition-all duration-500`}>
                                                    {/* Desktop delivery buttons removed */}

                                                    <button
                                                        onClick={() => setTrackingOrder(order)}
                                                        className="px-6 py-2 bg-slate-900 text-white rounded-full text-[9px] font-bold uppercase tracking-widest hover:bg-slate-800 transition-all hover:scale-105 active:scale-95 whitespace-nowrap"
                                                    >
                                                        Track
                                                    </button>
                                                    {renderVendorWhatsAppButton(order, '')}
                                                    <button
                                                        onClick={() => setSelectedReceipt(order)}
                                                        className="px-6 py-2 bg-slate-100 text-slate-900 rounded-full text-[9px] font-black uppercase tracking-widest hover:bg-slate-200 transition-all hover:scale-105 active:scale-95 whitespace-nowrap flex items-center gap-1.5"
                                                    >
                                                        <FileText className="w-3 h-3 text-slate-400 group-hover:text-slate-900" /> Receipt
                                                    </button>
                                                    {order.status === 'shipped' && (
                                                        <button
                                                            onClick={async () => {
                                                                const result = await Swal.fire({
                                                                    title: 'Received Package?',
                                                                    text: "Have you received your package from the courier? This will update your order status to Delivered.",
                                                                    icon: 'info',
                                                                    showCancelButton: true,
                                                                    confirmButtonColor: '#0F172A',
                                                                    confirmButtonText: 'Yes, Received'
                                                                });

                                                                if (result.isConfirmed) {
                                                                    try {
                                                                        const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api'}/orders/${order._id}/confirm-receipt`, {
                                                                            method: 'POST',
                                                                            credentials: 'include'
                                                                        });

                                                                        if (!response.ok) throw new Error('Failed to confirm receipt');

                                                                        // Update local state
                                                                        setOrders(prev => prev.map(o => o._id === order._id ? { ...o, status: 'delivered' } : o));

                                                                        Swal.fire('Updated!', 'Order marked as Delivered. Please let us know if you are satisfied with the items.', 'success');
                                                                    } catch (error: any) {
                                                                        Swal.fire('Error', escapeHtml(error.message), 'error');
                                                                    }
                                                                }
                                                            }}
                                                            className="px-6 py-2 bg-slate-900 text-white rounded-full text-[9px] font-bold uppercase tracking-widest hover:bg-slate-800 transition-all hover:scale-105 active:scale-95 whitespace-nowrap shadow-md shadow-slate-200"
                                                        >
                                                            Confirm Receipt
                                                        </button>
                                                    )}


                                                    {disputes.some(d => d.orderId === order._id || d.order?._id === order._id || d.order === order._id) ? (
                                                        <div className="flex flex-wrap items-center gap-2 justify-end">
                                                            <WhatsAppButton
                                                                phone={getVendorPhoneFromOrder(order)}
                                                                message={buildDisputeWhatsAppMessage({
                                                                    orderRef: order._id.slice(-6).toUpperCase(),
                                                                    category: disputes.find(d => d.orderId === order._id)?.category,
                                                                    senderName: user?.name,
                                                                    talkingTo: 'vendor',
                                                                })}
                                                                label="WhatsApp"
                                                                size="sm"
                                                            />
                                                            <Link
                                                                href={`/dispute/find?orderId=${order._id}`}
                                                                className="px-6 py-2 bg-slate-900 text-white rounded-full text-[9px] font-black uppercase tracking-widest hover:bg-slate-800 transition-all hover:scale-105 active:scale-95 whitespace-nowrap"
                                                            >
                                                                Dispute Center
                                                            </Link>
                                                        </div>
                                                    ) : (
                                                        <div className="flex flex-wrap items-center gap-2 justify-end">
                                                            <ReportToAdminLink
                                                                order={order}
                                                                customerName={user?.name}
                                                            />
                                                        </div>
                                                    )}
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    </div>
                );
            case 'profile':
                return (
                    <div className="max-w-4xl animate-in fade-in duration-500">
                        <div className="mb-8">
                            <h1 className="text-2xl font-black text-slate-900 uppercase tracking-tighter">Profile Settings</h1>
                            <p className="text-slate-500 text-sm mt-1">Manage your account details and delivery address.</p>
                        </div>

                        <div className="bg-white rounded-[40px] border border-slate-100 shadow-sm p-8 md:p-12 space-y-8">
                            <div className="flex items-center gap-6 pb-8 border-b border-slate-50">
                                <div className="relative w-24 h-24 rounded-full border-4 border-slate-50 overflow-hidden bg-slate-100 flex items-center justify-center group">
                                    {profileImage ? (
                                        <Image
                                            src={getImageUrl(profileImage)}
                                            alt="Profile"
                                            fill
                                            unoptimized={true}
                                            className="object-cover"

                                            onError={(e) => {
                                                const target = e.target as HTMLImageElement;
                                                target.src = '/product-1.jpg';
                                            }}
                                        />
                                    ) : (
                                        <User className="w-10 h-10 text-slate-300" />
                                    )}
                                    <div className="absolute inset-0 bg-black/20 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center cursor-pointer" onClick={() => fileInputRef.current?.click()}>
                                        <Star className="w-6 h-6 text-white" />
                                    </div>
                                </div>
                                <div>
                                    <input
                                        type="file"
                                        ref={fileInputRef}
                                        onChange={handleImageChange}
                                        className="hidden"
                                        accept="image/*"
                                    />
                                    <button
                                        onClick={() => fileInputRef.current?.click()}
                                        disabled={isUploadingImage}
                                        className="text-xs font-black text-slate-900 bg-brand-lemon border border-brand-lemon px-5 py-2.5 rounded-full hover:shadow-lg hover:scale-105 active:scale-95 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                                    >
                                        {isUploadingImage ? 'Uploading...' : 'Change Avatar'}
                                    </button>
                                    <p className="text-[10px] text-slate-400 mt-2 font-bold uppercase">Max Size: 2MB (.PNG, .JPG)</p>
                                </div>
                            </div>

                            <div className="grid md:grid-cols-2 gap-6">
                                <div className="space-y-1.5">
                                    <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Full Name</label>
                                    <input
                                        type="text"
                                        value={profileName}
                                        onChange={(e) => setProfileName(e.target.value)}
                                        className="w-full px-5 py-4 bg-slate-50 border-none rounded-2xl text-sm font-bold focus:ring-2 focus:ring-brand-lemon/20 transition-all"
                                    />
                                </div>
                                <div className="space-y-1.5">
                                    <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Email Address</label>
                                    <input
                                        type="email"
                                        value={profileEmail}
                                        readOnly
                                        className="w-full px-5 py-4 bg-slate-100 border-none rounded-2xl text-sm font-bold text-slate-500 cursor-not-allowed"
                                        title="Email cannot be changed here. Contact support if you need to update it."
                                    />
                                    <p className="text-[9px] font-bold text-slate-400 uppercase tracking-widest ml-1">Email is fixed to your login account</p>
                                </div>
                                <div className="space-y-1.5">
                                    <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Phone Number</label>
                                    <input
                                        type="text"
                                        value={profilePhone}
                                        onChange={(e) => setProfilePhone(e.target.value)}
                                        className="w-full px-5 py-4 bg-slate-50 border-none rounded-2xl text-sm font-bold focus:ring-2 focus:ring-brand-lemon/20 transition-all"
                                    />
                                </div>
                                <div className="space-y-1.5">
                                    <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">City / Town</label>
                                    <input
                                        type="text"
                                        value={profileCity}
                                        onChange={(e) => setProfileCity(e.target.value)}
                                        placeholder="Eg. East Legon"
                                        className="w-full px-5 py-4 bg-slate-50 border-none rounded-2xl text-sm font-bold focus:ring-2 focus:ring-brand-lemon/20 transition-all"
                                    />
                                </div>
                                <div className="space-y-1.5">
                                    <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Region</label>
                                    <select
                                        value={profileRegion}
                                        onChange={(e) => setProfileRegion(e.target.value)}
                                        className="w-full px-5 py-4 bg-slate-50 border-none rounded-2xl text-sm font-bold focus:ring-2 focus:ring-brand-lemon/20 transition-all appearance-none cursor-pointer"
                                    >
                                        <option value="" disabled>Select region</option>
                                        {GHANA_REGIONS.map((r) => (
                                            <option key={r} value={r}>{r}</option>
                                        ))}
                                    </select>
                                </div>
                                <div className="md:col-span-2 space-y-1.5">
                                    <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Full Delivery Address</label>
                                    <textarea
                                        rows={3}
                                        value={profileAddress}
                                        onChange={(e) => setProfileAddress(e.target.value)}
                                        className="w-full px-5 py-4 bg-slate-50 border-none rounded-2xl text-sm font-bold focus:ring-2 focus:ring-brand-lemon/20 resize-none"
                                        placeholder="Enter your full house/office address details..."
                                    />
                                </div>
                            </div>

                            <div className="sticky bottom-24 z-20 pt-6 pb-2 md:static md:bottom-auto md:pb-0">
                                <button
                                    onClick={handleUpdateProfile}
                                    disabled={isUpdating || isUploadingImage}
                                    className={`w-full md:w-auto px-10 py-4 bg-slate-900 text-white rounded-full font-bold text-sm tracking-wide hover:shadow-2xl transition-all shadow-slate-900/20 active:scale-95 ${isUpdating || isUploadingImage ? 'opacity-50 cursor-not-allowed' : ''}`}
                                >
                                    {isUpdating ? 'Saving Changes...' : isUploadingImage ? 'Wait for photo upload...' : 'Save Profile Changes'}
                                </button>
                            </div>
                        </div>
                    </div>
                );
            case 'wishlist':
                return (
                    <div className="space-y-8 animate-in fade-in duration-500">
                        <div>
                            <h1 className="text-2xl font-black text-slate-900 uppercase tracking-tighter">My Wishlist</h1>
                            <p className="text-slate-500 text-sm mt-1">Designs you've saved for later.</p>
                        </div>
                        <TableSearch
                            value={tableSearch}
                            onChange={setTableSearch}
                            placeholder="Search wishlist by name or vendor..."
                        />
                        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6 gap-6">
                            {filteredWishlistItems.length > 0 ? (
                                filteredWishlistItems.map((item: any, i: number) => (
                                    <ProductCard
                                        key={item._id || i}
                                        id={item.productId?._id}
                                        name={item.productId?.name || 'Unnamed Design'}
                                        price={item.productId?.price || 0}
                                        images={item.productId?.images || ['/product-1.jpg']}
                                        sizes={item.productId?.sizes}
                                        stock={item.productId?.stock || 0}
                                        trackStock={item.productId?.trackStock}
                                        vendorId={item.productId?.vendorId}
                                        index={i}
                                        duration={item.productId?.tailoringTime}
                                        imageLabels={item.productId?.imageLabels}
                                        initialWishlistState={true}
                                        description={item.productId?.description}

                                        vendorName={item.productId?.vendorName}
                                        storeSlug={item.productId?.storeSlug}
                                        hasSizes={item.productId?.hasSizes}
                                        hasColors={item.productId?.hasColors}
                                        colors={item.productId?.colors}
                                        listingMode={item.productId?.listingMode}
                                        whatsappLeadAvailable={item.productId?.whatsappLeadAvailable}
                                        hidePrice={item.productId?.hidePrice}
                                    />
                                ))
                            ) : (
                                <div className="col-span-full py-20 text-center">
                                    <Heart className="w-16 h-16 text-slate-100 mx-auto mb-4" />
                                    <p className="text-slate-400 font-bold uppercase tracking-widest text-[10px]">
                                        {(wishlist?.items?.length ?? 0) > 0 ? 'No items match your search.' : 'Your wishlist is lonely.'}
                                    </p>
                                    {(wishlist?.items?.length ?? 0) === 0 && (
                                        <Link href="/" className="text-sm font-black text-slate-900 underline mt-2 inline-block tracking-tighter uppercase">Browse Collection</Link>
                                    )}
                                </div>
                            )}
                        </div>
                    </div>
                );
            case 'notifications':
                return (
                    <div className="space-y-8 animate-in fade-in duration-500 max-w-4xl">
                        <div>
                            <h1 className="text-2xl font-black text-slate-900 uppercase tracking-tighter">Notifications</h1>
                        </div>
                        <TableSearch
                            value={tableSearch}
                            onChange={setTableSearch}
                            placeholder="Search notifications..."
                        />
                        <div className="space-y-4">
                            {filteredNotifications.length > 0 ? (
                                filteredNotifications.map((n, i) => (
                                    <div key={n._id || i} className={`p-5 rounded-[24px] flex gap-4 items-start transition-all border ${!n.isRead ? 'bg-white border-brand-lemon shadow-md' : 'bg-white border-slate-100 shadow-sm opacity-70'}`}>
                                        <div className={`w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 ${!n.isRead ? 'bg-brand-lemon text-slate-900' : 'bg-slate-50 text-slate-400'}`}>
                                            <Bell className="w-5 h-5" />
                                        </div>
                                        <div className="flex-1">
                                            <div className="flex justify-between items-start mb-1">
                                                <h3 className={`font-bold transition-colors ${!n.isRead ? 'text-slate-900' : 'text-slate-500'}`}>{n.title}</h3>
                                                <span className="text-[9px] font-black text-slate-300 uppercase shrink-0 ml-2">{new Date(n.createdAt).toLocaleDateString()}</span>
                                            </div>
                                            <p className="text-xs text-slate-500 leading-relaxed">{n.message}</p>
                                        </div>
                                    </div>
                                ))
                            ) : (
                                <div className="py-20 text-center bg-white rounded-[32px] border border-slate-100 shadow-sm">
                                    <MessageSquare className="w-12 h-12 text-slate-100 mx-auto mb-4" />
                                    <p className="text-slate-400 font-bold uppercase tracking-widest text-[10px]">
                                        {notifications.length > 0 ? 'No notifications match your search.' : 'No new notifications.'}
                                    </p>
                                    {notifications.length === 0 && (
                                        <p className="text-slate-300 text-xs mt-1">We'll notify you here about your orders and messages.</p>
                                    )}
                                </div>
                            )}
                        </div>
                    </div>
                );
            case 'help':
                return (
                    <div className="space-y-8 animate-in fade-in duration-500 max-w-5xl">
                        <div>
                            <h1 className="text-2xl font-black text-slate-900 uppercase tracking-tighter">Help & Support</h1>
                            <p className="text-slate-500 text-sm mt-1">We're here to ensure you have the best fashion experience.</p>
                        </div>
                        <div className="grid md:grid-cols-2 gap-6">
                            {[
                                { title: 'Report Issue', label: getFlaReportEmail(), icon: ShieldAlert, color: 'text-red-500', action: () => reportToFlaAdmin() },
                                { title: 'Live Support', label: getFlaSupportEmail(), icon: MessageSquare, color: 'text-blue-500', action: () => setShowLiveSupport(true) },
                            ].map((s, i) => (
                                <button key={i} onClick={s.action} className="flex items-center gap-5 p-6 bg-white rounded-[32px] border border-slate-100 shadow-sm hover:shadow-xl transition-all cursor-pointer group text-left">
                                    <div className={`w-12 h-12 rounded-2xl bg-slate-50 ${s.color} flex items-center justify-center group-hover:scale-110 transition-transform`}>
                                        <s.icon className="w-6 h-6" />
                                    </div>
                                    <div>
                                        <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">{s.label}</p>
                                        <h3 className="font-bold text-slate-900 text-lg">{s.title}</h3>
                                    </div>
                                    <ChevronRight className="w-5 h-5 text-slate-200 ml-auto" />
                                </button>
                            ))}
                        </div>

                        <p className="text-center text-[10px] text-slate-400 font-bold uppercase tracking-widest">
                            Need a formal case in the app?{' '}
                            <button
                                type="button"
                                onClick={() => setShowDisputeForm(true)}
                                className="text-slate-600 underline hover:text-slate-900"
                            >
                                File dispute in Dispute Center
                            </button>
                        </p>

                        {/* Recent Disputes List */}
                        <div className="mt-8">
                            <h2 className="text-xl font-black text-slate-900 uppercase tracking-tighter mb-4">Recent Disputes</h2>
                            <TableSearch
                                value={tableSearch}
                                onChange={setTableSearch}
                                placeholder="Search disputes by order, category..."
                                className="mb-6"
                            />
                            {filteredDisputes.length > 0 ? (
                                <div className="bg-white rounded-[32px] border border-slate-100 shadow-sm overflow-hidden">
                                    {filteredDisputes.map((dispute) => (
                                        <div key={dispute._id} className="p-6 border-b border-slate-50 last:border-none flex flex-col md:flex-row gap-4 justify-between items-start md:items-center hover:bg-slate-50/50 transition-colors">
                                            <div className="flex-1">
                                                <div className="flex items-center gap-2 mb-1">
                                                    <span className={`px-2.5 py-1 rounded-full text-[9px] font-black uppercase tracking-widest ${dispute.status === 'resolved' ? 'bg-emerald-50 text-emerald-600' :
                                                        dispute.status === 'closed' ? 'bg-slate-100 text-slate-500' :
                                                            'bg-orange-50 text-orange-600'
                                                        }`}>
                                                        {dispute.status}
                                                    </span>
                                                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">
                                                        Opened {new Date(dispute.createdAt).toLocaleDateString()}
                                                    </span>
                                                </div>
                                                <h3 className="font-bold text-slate-900 text-sm">{dispute.category}</h3>
                                                <p className="text-xs text-slate-500 mt-1 line-clamp-1">
                                                    <span className="font-bold text-slate-400">Order #{dispute.orderId.slice(-6).toUpperCase()}</span> — {dispute.description}
                                                </p>
                                            </div>
                                            <div className="flex flex-col sm:flex-row gap-2 w-full md:w-auto">
                                                <WhatsAppButton
                                                    phone={getVendorPhoneFromOrder(orders.find((o) => o._id === dispute.orderId) || {})}
                                                    message={buildDisputeWhatsAppMessage({
                                                        orderRef: dispute.orderId?.slice(-6).toUpperCase(),
                                                        category: dispute.category,
                                                        senderName: user?.name,
                                                        talkingTo: 'vendor',
                                                    })}
                                                    label="WhatsApp Vendor"
                                                    size="sm"
                                                />
                                                <Link
                                                    href={`/dispute/${dispute._id}`}
                                                    className="px-6 py-2.5 bg-slate-900 text-white rounded-full text-[10px] font-black uppercase tracking-widest hover:bg-slate-800 transition-all text-center flex items-center justify-center"
                                                >
                                                    Dispute Center
                                                </Link>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            ) : (
                                <div className="text-center py-12 px-6 bg-white rounded-[32px] border border-slate-100 border-dashed">
                                    <ShieldAlert className="w-10 h-10 text-slate-200 mx-auto mb-4" />
                                    <p className="text-xs font-black text-slate-400 uppercase tracking-widest">
                                        {disputes.length > 0 ? 'No disputes match your search.' : 'No Active Disputes'}
                                    </p>
                                    {disputes.length === 0 && (
                                        <p className="text-xs text-slate-300 mt-1">If you have issues with an order, report it above.</p>
                                    )}
                                </div>
                            )}
                        </div>
                    </div>
                );
            default:
                return null;
        }
    };

    if (!isHydrated || isLoading) {
        return (
            <div className="min-h-screen bg-[#FDFDFF] flex items-center justify-center">
                <div className="flex flex-col items-center gap-4">
                    <div className="w-12 h-12 border-4 border-slate-100 border-t-brand-lemon rounded-full animate-spin" />
                    <p className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em]">Synchronizing Lifestyle...</p>
                </div>
            </div>
        );
    }

    if (!isAuthenticated) return null;

    return (
        <main className="min-h-screen bg-[#FDFDFF] flex flex-col md:flex-row">
            {/* Sidebar Overlay */}
            <div className={`fixed inset-0 bg-black/40 backdrop-blur-sm z-[200] transition-opacity duration-300 md:hidden ${isSidebarOpen ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}>
                <div className={`absolute top-0 left-0 w-[80%] h-full bg-white transition-transform duration-500 ease-out ${isSidebarOpen ? 'translate-x-0' : '-translate-x-full'}`}>
                    <div className="flex flex-col h-full bg-white">
                        <div className="p-8 pb-12 flex justify-between items-center bg-white">
                            <Image 
                                src="/logo.jpeg" 
                                alt="FLA Logo" 
                                width={40} 
                                height={40} 
                                className="h-10 w-auto object-contain rounded-lg"
                            />
                            <button onClick={() => setIsSidebarOpen(false)} className="p-2 text-slate-400">
                                <X className="w-6 h-6" />
                            </button>
                        </div>
                        <nav className="flex-1 px-4 space-y-2">
                            {sidebarItems.map((item) => (
                                <button
                                    key={item.id}
                                    onClick={() => {
                                        setActiveSection(item.id as DashboardSection);
                                        setIsSidebarOpen(false);
                                    }}
                                    className={`w-full flex items-center gap-4 px-6 py-4 rounded-full text-xs font-bold tracking-wider transition-all ${activeSection === item.id ? 'bg-slate-900 text-brand-lemon' : 'text-slate-400 hover:text-slate-900'
                                        }`}
                                >
                                    <item.icon className="w-4 h-4" />
                                    {item.label}
                                </button>
                            ))}
                        </nav>
                        <div className="p-8 border-t border-slate-50 space-y-4">
                            <Link href="/">
                                <button className="flex items-center gap-4 text-xs font-bold text-slate-400 hover:text-slate-900 w-full text-left">
                                    <ArrowLeft className="w-4 h-4" /> Launch Store
                                </button>
                            </Link>
                            <button onClick={handleLogout} className="flex items-center gap-4 text-xs font-bold text-red-500 hover:translate-x-1 transition-transform w-full text-left">
                                <LogOut className="w-4 h-4" /> Logout Account
                            </button>
                        </div>
                    </div>
                </div>
            </div>

            {/* Desktop Sidebar */}
            <aside className="hidden md:flex flex-col w-[280px] h-screen bg-white border-r border-slate-100 sticky top-0 overflow-y-auto">
                <div className="p-10 pt-12 pb-16 flex items-center justify-center">
                    <Link href="/">
                        <Image 
                            src="/logo.jpeg" 
                            alt="FLA Logo" 
                            width={80} 
                            height={80} 
                            className="h-14 w-auto object-contain rounded-2xl shadow-xl shadow-slate-200/50"
                        />
                    </Link>
                </div>

                <nav className="flex-1 px-6 space-y-3">
                    {sidebarItems.map((item) => (
                        <button
                            key={item.id}
                            onClick={() => setActiveSection(item.id as DashboardSection)}
                            className={`w-full flex items-center gap-4 px-6 py-4 rounded-full text-xs font-bold tracking-widest uppercase transition-all whitespace-nowrap group ${activeSection === item.id ? 'bg-slate-900 text-brand-lemon shadow-xl shadow-slate-900/10' : 'text-slate-400 hover:text-slate-900'
                                }`}
                        >
                            <item.icon className={`w-4 h-4 transition-transform ${activeSection === item.id ? 'scale-110' : 'group-hover:translate-x-1'}`} />
                            {item.label}
                        </button>
                    ))}
                </nav>



                <div className="p-10 border-t border-slate-50 space-y-4">
                    <Link href="/">
                        <button className="flex items-center gap-4 text-[10px] font-black uppercase tracking-[0.2em] text-slate-400 hover:text-slate-900 hover:translate-x-1 transition-all group w-full text-left">
                            <ArrowLeft className="w-3.5 h-3.5 group-hover:-translate-x-1 transition-transform" /> Launch Store
                        </button>
                    </Link>
                    <button onClick={handleLogout} className="flex items-center gap-4 text-[10px] font-black uppercase tracking-[0.2em] text-red-500 hover:translate-x-1 transition-transform active:scale-95 w-full text-left">
                        <LogOut className="w-3.5 h-3.5" /> Logout
                    </button>
                </div>
            </aside>

            {/* Dashboard Mobile Header */}
            <header className="md:hidden fixed top-0 left-0 w-full z-[80] bg-white/95 backdrop-blur-md border-b border-slate-100 h-16 flex items-center justify-between px-6">
                <Link href="/">
                    <Image 
                        src="/logo.jpeg" 
                        alt="FLA Logo" 
                        width={40} 
                        height={40} 
                        className="h-8 w-auto object-contain rounded-lg"
                    />
                </Link>
                <button
                    onClick={() => setIsSidebarOpen(true)}
                    className="p-2 bg-slate-900 text-white rounded-full shadow-lg"
                >
                    <Menu className="w-4 h-4" />
                </button>
            </header>

            {/* Main Content Area */}
            <div className="flex-1 min-h-screen md:h-screen md:overflow-y-auto overflow-x-hidden relative">
                {/* Fixed Top Bar (Desktop Only) */}
                <header className="hidden md:flex sticky top-0 z-50 bg-[#FDFDFF]/80 backdrop-blur-md px-10 py-6 items-center justify-between border-b border-slate-100/50">
                    <div className="relative w-96 max-w-sm">
                        <input
                            type="search"
                            placeholder={
                                activeSection === 'orders' ? 'Search orders...' :
                                activeSection === 'wishlist' ? 'Search wishlist...' :
                                activeSection === 'notifications' ? 'Search notifications...' :
                                activeSection === 'help' ? 'Search disputes...' :
                                'Search orders...'
                            }
                            value={tableSearch}
                            onChange={(e) => setTableSearch(e.target.value)}
                            className="w-full bg-white py-3 pl-12 pr-6 rounded-full border border-slate-100 text-xs font-bold focus:ring-2 focus:ring-brand-lemon/20 transition-all shadow-sm"
                        />
                        <Search className="w-4 h-4 text-slate-300 absolute left-5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    </div>
                    <div className="flex items-center gap-4">
                        <div className="text-right">
                            <p className="text-xs font-black text-slate-900 uppercase tracking-tighter">{user?.name || 'Customer'}</p>
                            <p className="text-[9px] font-black text-brand-lemon uppercase tracking-widest">Premium Member</p>
                        </div>
                        <div className="w-10 h-10 rounded-full bg-slate-900 flex items-center justify-center text-white border-2 border-brand-lemon shadow-lg overflow-hidden relative">
                            {profileImage ? (
                                <Image src={getImageUrl(profileImage)} alt="User" fill className="object-cover" unoptimized={true} />
                            ) : (
                                <User className="w-5 h-5" />
                            )}
                        </div>
                    </div>
                </header>

                <div className="p-6 md:p-12 pt-24 md:pt-12 pb-28 w-full max-w-[95%] mx-auto">
                    {renderContent()}
                </div>

                {/* Live Support / Chat UI */}
                {showLiveSupport && (
                    <div className="fixed z-[400] left-4 right-4 bottom-24 md:left-auto md:right-8 md:bottom-8 w-auto max-w-sm animate-in slide-in-from-bottom-10 duration-500">
                        <div className="bg-white rounded-[32px] shadow-2xl border border-slate-100 overflow-hidden">
                            <div className="bg-slate-900 p-6 text-white flex justify-between items-center">
                                <div className="flex items-center gap-3">
                                    <div className="w-10 h-10 rounded-full bg-brand-lemon flex items-center justify-center text-slate-900">
                                        <User className="w-5 h-5" />
                                    </div>
                                    <div>
                                        <div className="flex items-center gap-2">
                                            <p className="text-[10px] font-black text-brand-lemon uppercase tracking-widest">Active Stylist</p>
                                            <span className="w-1.5 h-1.5 bg-emerald-500 rounded-full animate-pulse" />
                                        </div>
                                        <h4 className="font-bold">Afiwa (Expert)</h4>
                                    </div>
                                </div>
                                <button onClick={() => setShowLiveSupport(false)} className="p-2 hover:bg-white/10 rounded-full transition-colors">
                                    <X className="w-5 h-5" />
                                </button>
                            </div>
                            <div className="h-96 bg-slate-50 p-6 overflow-y-auto space-y-4">
                                <div className="bg-white p-4 rounded-2xl rounded-tl-none shadow-sm max-w-[85%]">
                                    <p className="text-xs text-slate-600 leading-relaxed">Hi {user?.name}! I'm Afiwa, your head stylist today. How can I help with your design?</p>
                                </div>
                                <div className="bg-brand-lemon p-4 rounded-2xl rounded-tr-none shadow-sm max-w-[85%] ml-auto">
                                    <p className="text-xs text-slate-900 font-bold leading-relaxed">I'm having issues with the fabric selection for my latest order.</p>
                                </div>
                            </div>
                            <div className="p-4 bg-white border-t border-slate-100 flex gap-2">
                                <input
                                    value={chatInput}
                                    onChange={(e) => setChatInput(e.target.value)}
                                    onKeyPress={(e) => e.key === 'Enter' && handleSendMessage()}
                                    placeholder="Type your message, we'll email support..."
                                    className="flex-1 bg-slate-50 border-none rounded-full px-5 py-3 text-xs font-bold focus:ring-2 focus:ring-brand-lemon/20"
                                />
                                <button
                                    onClick={handleSendMessage}
                                    className="w-12 h-12 bg-slate-900 text-white rounded-full flex items-center justify-center active:scale-90 transition-transform hover:bg-emerald-600 group"
                                >
                                    <ArrowRight className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
                                </button>
                            </div>
                            <div className="bg-slate-50 px-6 py-2 border-t border-slate-100">
                                <p className="text-[8px] font-black text-slate-400 uppercase text-center tracking-widest">Sent to {getFlaSupportEmail()}</p>
                            </div>
                        </div>
                    </div>
                )}

                {/* Dispute Modal */}
                {showDisputeForm && (
                    <div className="fixed inset-0 z-[350] flex items-center justify-center p-4">
                        <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-md" onClick={() => setShowDisputeForm(false)} />
                        <div className="relative bg-white w-full max-w-xl rounded-[40px] shadow-2xl overflow-hidden animate-in zoom-in-95 duration-300">
                            <div className="p-10">
                                <div className="flex justify-between items-start mb-10">
                                    <div>
                                        <p className="text-[10px] font-black text-red-500 uppercase tracking-widest mb-1">Resolution Center</p>
                                        <h2 className="text-2xl font-black text-slate-900 uppercase tracking-tighter">Open a Dispute</h2>
                                    </div>
                                    <button onClick={() => setShowDisputeForm(false)} className="p-3 bg-slate-50 rounded-full hover:bg-slate-100 transition-colors">
                                        <X className="w-5 h-5 text-slate-400" />
                                    </button>
                                </div>

                                <div className="space-y-6">
                                    <div className="space-y-2">
                                        <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Select Order</label>
                                        <select
                                            value={disputeOrderId}
                                            onChange={(e) => setDisputeOrderId(e.target.value)}
                                            className="w-full px-5 py-4 bg-slate-50 border-none rounded-2xl text-sm font-bold focus:ring-2 focus:ring-brand-lemon/20"
                                        >
                                            <option value="">Select an order...</option>
                                            {orders.map(o => (
                                                <option key={o._id} value={o._id}>Order #ORD-{o._id.slice(-6).toUpperCase()} - {o.items[0]?.name}</option>
                                            ))}
                                        </select>
                                    </div>
                                    <div className="space-y-2">
                                        <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Problem Category</label>
                                        <div className="grid grid-cols-2 gap-3">
                                            {['Wrong Sizing', 'Print Quality', 'Late Delivery', 'Fabric Issue'].map(c => (
                                                <button
                                                    key={c}
                                                    onClick={() => setDisputeCategory(c)}
                                                    className={`py-3 px-4 rounded-xl text-[10px] font-bold transition-all text-left border ${disputeCategory === c ? 'bg-slate-900 text-brand-lemon border-slate-900' : 'bg-white border-slate-100 text-slate-600 hover:border-brand-lemon'}`}
                                                >
                                                    {c}
                                                </button>
                                            ))}
                                        </div>
                                    </div>
                                    <div className="space-y-2">
                                        <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Evidence / Description</label>
                                        <textarea
                                            rows={4}
                                            value={disputeDescription}
                                            onChange={(e) => setDisputeDescription(e.target.value)}
                                            className="w-full px-5 py-4 bg-slate-50 border-none rounded-2xl text-sm font-bold focus:ring-2 focus:ring-brand-lemon/20 resize-none"
                                            placeholder="Describe the issue in detail..."
                                        />
                                    </div>
                                </div>

                                <div className="mt-10 flex gap-4">
                                    <button onClick={() => setShowDisputeForm(false)} className="flex-1 py-4 bg-slate-50 text-slate-400 rounded-full font-bold text-xs uppercase tracking-widest">Cancel</button>
                                    <button
                                        onClick={handleSubmitDispute}
                                        disabled={isSubmittingDispute}
                                        className="flex-[2] py-4 bg-slate-900 text-white rounded-full font-bold text-xs uppercase tracking-widest shadow-xl shadow-slate-900/20 active:scale-95 transition-all disabled:opacity-50"
                                    >
                                        {isSubmittingDispute ? 'Submitting...' : 'Submit Dispute Case'}
                                    </button>
                                </div>
                            </div>
                        </div>
                    </div>
                )}



                {/* Tracking Modal */}
                {trackingOrder && (
                    <div className="fixed inset-0 z-[300] flex items-center justify-center p-4">
                        <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-md" onClick={() => setTrackingOrder(null)} />
                        <div className="relative bg-white w-full max-w-xl rounded-[40px] shadow-2xl overflow-hidden animate-in zoom-in-95 duration-300">
                            {/* Modal Header */}
                            <div className="flex items-center justify-between p-8 border-b border-slate-50">
                                <div>
                                    <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1">Live Tracking</p>
                                    <h2 className="text-xl font-black text-slate-900 uppercase tracking-tighter">Order #ORD-{trackingOrder._id.slice(-6).toUpperCase()}</h2>
                                </div>
                                <button onClick={() => setTrackingOrder(null)} className="p-3 bg-slate-50 rounded-full hover:bg-slate-100 transition-colors">
                                    <X className="w-5 h-5 text-slate-400" />
                                </button>
                            </div>

                            <div className="p-8 space-y-8 max-h-[70vh] overflow-y-auto">
                                {/* Current Activity Indicator — hidden for unpaid pending orders */}
                                {(() => {
                                    if (trackingOrder.status === 'pending' && !trackingOrder.isPaid) {
                                        return null;
                                    }
                                    const getStatusInfo = (status: string) => {
                                        switch (status) {
                                            case 'pending': return { label: 'Order Placed', desc: 'Your order has been received', color: 'bg-brand-lemon' };
                                            case 'funds_captured': case 'payment_verified': return { label: 'Payment Verified', desc: 'Payment secured via Paystack', color: 'bg-emerald-500' };
                                            case 'confirmed': return { label: 'Order Confirmed', desc: 'Vendor has accepted your request', color: 'bg-blue-500' };
                                            case 'processing': case 'in_printing': return { label: 'In Production', desc: 'Your bespoke design is being crafted', color: 'bg-purple-500' };
                                            case 'preparing_shipment': return { label: 'Preparing Shipment', desc: 'Vendor is packaging your items', color: 'bg-indigo-500' };
                                            case 'in_transit_to_first_mile':
                                            case 'arrived_at_first_mile':
                                            case 'in_transit_to_last_mile':
                                            case 'in_transit':
                                            case 'shipped':
                                                return { label: 'In Transit', desc: 'Your package is on its way to you', color: 'bg-brand-lemon' };
                                            case 'delivered': return { label: 'Delivered', desc: 'Package arrived at destination', color: 'bg-emerald-600' };
                                            case 'completed': return { label: 'Order Completed', desc: 'Transaction finalized', color: 'bg-slate-900' };
                                            case 'disputed': return { label: 'In Dispute', desc: 'Resolution center is reviewing case', color: 'bg-red-500' };
                                            case 'cancelled': return { label: 'Cancelled', desc: 'This order has been terminated', color: 'bg-slate-400' };
                                            default: return { label: 'Status Update', desc: 'Tracking your order progress', color: 'bg-slate-900' };
                                        }
                                    };
                                    const info = getStatusInfo(trackingOrder.status);
                                    return (
                                        <div className="bg-slate-900 rounded-[32px] p-6 text-white relative overflow-hidden">
                                            <div className="relative z-10">
                                                <div className="flex items-center gap-2 mb-2">
                                                    <div className={`w-2 h-2 rounded-full ${info.color} animate-pulse`} />
                                                    <span className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-400">Current Activity</span>
                                                </div>
                                                <h3 className="text-2xl font-black uppercase tracking-tighter mb-1">{info.label}</h3>
                                                <p className="text-xs text-slate-400 font-medium">{info.desc}</p>
                                            </div>
                                            <div className="absolute top-0 right-0 w-32 h-full opacity-10 pointer-events-none">
                                                <svg width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none">
                                                    <path d="M0 0 L100 0 L100 100 Z" fill="white" />
                                                </svg>
                                            </div>
                                        </div>
                                    );
                                })()}

                                {/* Order Summary Mini */}
                                <div className="flex items-center gap-5 p-4 bg-slate-50 rounded-[24px]">
                                    <div className="relative w-16 h-20 rounded-xl overflow-hidden shadow-sm">
                                        <Image
                                            src={getImageUrl(trackingOrder.items[0]?.image || '/product-1.jpg')}
                                            alt="p"
                                            fill
                                            className="object-cover"
                                            unoptimized={true}
                                            onError={(e) => {
                                                const target = e.target as HTMLImageElement;
                                                target.src = '/product-1.jpg';
                                            }}
                                        />
                                    </div>
                                    <div>
                                        <h3 className="font-bold text-slate-900">{trackingOrder.items[0]?.name || 'Multiple Items'}</h3>
                                        <p className="text-xs text-slate-500 font-medium">Bespoke Production • GH₵ {trackingOrder.totalAmount}</p>
                                    </div>
                                    {(() => {
                                        const estimatedDelivery = getOrderEstimatedDelivery(trackingOrder);
                                        if (!estimatedDelivery) return null;
                                        return (
                                            <div className="ml-auto text-right">
                                                <p className="text-[10px] font-black text-brand-lemon uppercase tracking-wider">Estimated Delivery</p>
                                                <p className="text-sm font-black text-slate-900">{estimatedDelivery}</p>
                                            </div>
                                        );
                                    })()}
                                </div>

                                {canShowOrderWhatsApp(trackingOrder) && (
                                    <WhatsAppButton
                                        fullWidth
                                        size="lg"
                                        phone={getVendorPhoneFromOrder(trackingOrder)}
                                        message={buildCustomerToVendorMessage(trackingOrder, user?.name)}
                                        label={`WhatsApp ${trackingOrder.vendorName || 'Vendor'}`}
                                    />
                                )}

                                {/* Tracking Stepper */}
                                <div className="relative space-y-6 pl-2">
                                    <div className="absolute left-[17px] top-2 bottom-2 w-0.5 bg-slate-100" />
                                    {(() => {
                                        const status = trackingOrder.status;
                                        const isPaid = Boolean(trackingOrder.isPaid);
                                        const isPassed = (current: string, target: string[]) => target.includes(current);
                                        const paymentComplete = isPaid || isPassed(status, ['funds_captured', 'payment_verified', 'confirmed', 'processing', 'in_printing', 'preparing_shipment', 'in_transit_to_first_mile', 'in_transit', 'arrived_at_first_mile', 'in_transit_to_last_mile', 'shipped', 'delivered', 'completed']);

                                        const trackingSteps = [
                                            { 
                                                title: 'Order Placed', 
                                                time: 'Recently', 
                                                desc: 'Your fashion request has been received.', 
                                                done: true 
                                            },
                                            ...(paymentComplete ? [{
                                                title: 'Payment Verified', 
                                                time: 'Done',
                                                desc: 'Payment secured via Paystack.',
                                                done: true
                                            }] : []),
                                            { 
                                                title: 'In Production', 
                                                time: isPassed(status, ['processing', 'in_printing', 'preparing_shipment', 'in_transit_to_first_mile', 'in_transit', 'arrived_at_first_mile', 'in_transit_to_last_mile', 'shipped', 'delivered', 'completed']) ? 'Done' : (status === 'processing' || status === 'in_printing') ? 'In Progress' : 'Pending', 
                                                desc: 'Stylists are working on your design.', 
                                                done: isPassed(status, ['processing', 'in_printing', 'preparing_shipment', 'in_transit_to_first_mile', 'in_transit', 'arrived_at_first_mile', 'in_transit_to_last_mile', 'shipped', 'delivered', 'completed']) 
                                            },
                                            { 
                                                title: 'Preparing Shipment', 
                                                time: isPassed(status, ['in_transit_to_first_mile', 'in_transit', 'arrived_at_first_mile', 'in_transit_to_last_mile', 'shipped', 'delivered', 'completed']) ? 'Done' : status === 'preparing_shipment' ? 'In Progress' : 'Pending', 
                                                desc: 'Vendor is carefully packaging your items.', 
                                                done: isPassed(status, ['in_transit_to_first_mile', 'in_transit', 'arrived_at_first_mile', 'in_transit_to_last_mile', 'shipped', 'delivered', 'completed']) 
                                            },
                                            { 
                                                title: 'In Transit', 
                                                time: isPassed(status, ['delivered', 'completed']) ? 'Done' : isPassed(status, ['in_transit_to_first_mile', 'arrived_at_first_mile', 'in_transit_to_last_mile', 'in_transit', 'shipped']) ? 'In Progress' : 'Pending', 
                                                desc: 'On its way to your location.', 
                                                done: isPassed(status, ['delivered', 'completed']) 
                                            },
                                            { 
                                                title: 'Shipment Delivered', 
                                                time: isPassed(status, ['delivered', 'completed']) ? 'Finalized' : 'Pending', 
                                                desc: isPassed(status, ['delivered', 'completed']) ? `Arrived via ${trackingOrder.carrier || 'FLA Logistics'} (Tracking: ${trackingOrder.trackingNumber || 'N/A'})` : 'Package handed over to recipient.', 
                                                done: isPassed(status, ['delivered', 'completed']) 
                                            },
                                        ];

                                        return trackingSteps.map((s, idx) => {
                                            const isActive = s.time === 'In Progress';
                                            const isHighlighted = s.done || isActive;
                                            return (
                                            <div key={idx} className={`relative flex gap-6 transition-all duration-500 ${isHighlighted ? 'opacity-100' : 'opacity-20 translate-x-1'}`}>
                                                <div className={`w-3 h-3 rounded-full mt-1.5 z-10 border-2 border-white ring-4 transition-all duration-700 ${s.done ? 'bg-brand-lemon ring-brand-lemon/30' : isActive ? 'bg-brand-lemon/60 ring-brand-lemon/20 animate-pulse' : 'bg-slate-200 ring-slate-50'}`} />
                                                <div className="flex-1">
                                                    <div className="flex justify-between items-start">
                                                        <h4 className={`font-bold text-sm transition-colors ${isHighlighted ? 'text-slate-900' : 'text-slate-400'}`}>{s.title}</h4>
                                                        <span className={`text-[9px] font-black uppercase transition-colors ${isHighlighted ? (isActive ? 'text-brand-lemon' : 'text-slate-500') : 'text-slate-300'}`}>{s.time}</span>
                                                    </div>
                                                    <p className={`text-[11px] mt-0.5 transition-colors ${isHighlighted ? 'text-slate-600' : 'text-slate-300'}`}>{s.desc}</p>
                                                </div>
                                            </div>
                                        );
                                        });
                                    })()}
                                </div>

                                {/* Map / Courier Placeholder */}
                                <div className="p-6 bg-slate-900 rounded-[32px] text-white flex items-center justify-between">
                                    <div className="flex items-center gap-4">
                                        <div className="w-10 h-10 rounded-full bg-brand-lemon flex items-center justify-center text-slate-900">
                                            <Truck className="w-5 h-5" />
                                        </div>
                                        <div>
                                            <p className="text-[9px] font-black text-brand-lemon uppercase tracking-widest">Courier Partner</p>
                                            <p className="text-xs font-bold">{trackingOrder.carrier || 'FLA Logistics'}</p>
                                            <p className="text-[10px] text-slate-400 font-mono">{trackingOrder.trackingNumber || 'Tracking Pending'}</p>
                                        </div>
                                    </div>
                                    <div className="relative w-12 h-12 bg-white p-1 rounded-lg border border-white/20">
                                        {/* @ts-ignore */}
                                        <img
                                            src={`https://api.qrserver.com/v1/create-qr-code/?size=100x100&data=${encodeURIComponent(isHydrated ? window.location.origin + '/track/' + trackingOrder._id : '')}`}
                                            alt="tracking qr"
                                            className="w-full h-full"
                                        />
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                )}

                {/* Receipt Modal */}
                {selectedReceipt && (
                    <div className="fixed inset-0 z-[500] flex items-center justify-center p-4">
                        <div className="absolute inset-0 bg-slate-900/80 backdrop-blur-sm" onClick={() => setSelectedReceipt(null)} />
                        <div className="relative bg-white w-full max-w-2xl rounded-[32px] shadow-2xl overflow-hidden animate-in zoom-in-95 duration-300 flex flex-col max-h-[90vh]">
                            {/* Receipt Content */}
                            <div id="printable-receipt" className="flex-1 overflow-y-auto p-8 md:p-12 bg-white">
                                <div className="flex justify-between items-start mb-10 pb-10 border-b-2 border-slate-50">
                                    <div>
                                        <div className="flex items-center gap-3 mb-4">
                                            <Image 
                                                src="/logo.jpeg" 
                                                alt="FLA Logo" 
                                                width={40} 
                                                height={40} 
                                                className="h-10 w-auto object-contain rounded-lg shadow-sm"
                                            />
                                        </div>
                                        <p className="text-[10px] text-slate-400 font-bold uppercase tracking-[0.2em]">Official Transaction Receipt</p>
                                    </div>
                                    <div className="text-right">
                                        <h2 className="text-2xl font-black text-slate-900 tracking-tighter uppercase mb-1 flex items-center justify-end gap-2">
                                            <span className="text-xs text-slate-400 font-medium">TOTAL:</span> GH₵ {selectedReceipt.totalAmount}
                                        </h2>
                                        <div className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[9px] font-black uppercase tracking-widest ${selectedReceipt.isPaid ? 'bg-emerald-50 text-emerald-600' : 'bg-orange-50 text-orange-600'}`}>
                                            {selectedReceipt.isPaid ? (
                                                <React.Fragment>
                                                    <CheckCircle2 className="w-3 h-3" /> Payment Verified
                                                </React.Fragment>
                                            ) : (
                                                <React.Fragment>
                                                    <Clock className="w-3 h-3" /> Payment Pending
                                                </React.Fragment>
                                            )}
                                        </div>
                                    </div>
                                </div>

                                <div className="grid grid-cols-2 gap-10 mb-12">
                                    <div>
                                        <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-3">Customer Details</p>
                                        <p className="font-bold text-slate-900 text-sm md:text-base">{user?.name}</p>
                                        <p className="text-xs text-slate-500 mt-1">{user?.email}</p>
                                        <p className="text-xs text-slate-500">{user?.phone || user?.location}</p>
                                    </div>
                                    <div className="text-right">
                                        <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-3">Order Information</p>
                                        <p className="text-sm text-slate-900 font-bold">#ORD-{selectedReceipt._id.slice(-6).toUpperCase()}</p>
                                        <p className="text-xs text-slate-500 mt-1">{new Date(selectedReceipt.createdAt).toLocaleDateString()}</p>
                                        <p className="text-xs text-slate-500">{selectedReceipt.paymentStatus === 'paid' ? 'Paystack Transaction' : 'Platform Settlement'}</p>
                                    </div>
                                </div>

                                {/* Itemized List */}
                                <div className="space-y-4 mb-12">
                                    <div className="md:hidden divide-y divide-slate-100">
                                        {selectedReceipt.items.map((item: any, i: number) => (
                                            <div key={i} className="py-6 space-y-4">
                                                <div className="flex justify-between items-start gap-4">
                                                    <div className="min-w-0">
                                                        <p className="font-black text-slate-900 text-[13px] uppercase tracking-tighter truncate">{item.name}</p>
                                                        <p className="text-[10px] text-slate-400 font-black uppercase tracking-widest mt-1">SIZE: {item.size} • QTY: {item.quantity}</p>
                                                    </div>
                                                    <p className="font-black text-slate-900 text-sm tabular-nums whitespace-nowrap">GH₵ {(item.price * (item.quantity || 1)).toLocaleString()}</p>
                                                </div>
                                            </div>
                                        ))}
                                    </div>

                                    <table className="hidden md:table w-full">
                                        <thead>
                                            <tr className="border-b border-slate-100">
                                                <th className="py-4 text-[10px] font-black text-slate-400 uppercase tracking-widest text-left">Item Description</th>
                                                <th className="py-4 text-[10px] font-black text-slate-400 uppercase tracking-widest text-center w-20">Qty</th>
                                                <th className="py-4 text-[10px] font-black text-slate-400 uppercase tracking-widest text-right w-32">Amount</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-slate-50">
                                            {selectedReceipt.items.map((item: any, i: number) => (
                                                <tr key={i}>
                                                    <td className="py-6">
                                                        <p className="font-bold text-slate-900 text-sm">{item.name}</p>
                                                        <p className="text-[10px] text-slate-400 font-medium mt-1 uppercase tracking-wider">
                                                            Size: {item.size} • Studio: {selectedReceipt.vendorName || 'FLA Studio'}
                                                        </p>
                                                    </td>
                                                    <td className="py-6 text-center text-sm font-bold text-slate-900">{item.quantity}</td>
                                                    <td className="py-6 text-right font-sans font-black text-slate-900">GH₵ {(item.price * (item.quantity || 1)).toLocaleString()}</td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>

                                <div className="space-y-3 pt-6 border-t-2 border-slate-50 mb-12">
                                    <div className="flex justify-between items-center text-slate-500">
                                        <span className="text-[10px] font-black uppercase tracking-widest">Subtotal</span>
                                        <span className="font-sans font-bold">GH₵ {selectedReceipt.totalAmount}</span>
                                    </div>
                                    <div className="flex justify-between items-center text-slate-500">
                                        <span className="text-[10px] font-black uppercase tracking-widest">Processing Fee</span>
                                        <span className="font-sans font-bold">GH₵ 0.00</span>
                                    </div>
                                    <div className="flex justify-between items-center pt-4 border-t border-slate-100">
                                        <span className="font-black text-slate-900 uppercase tracking-widest text-xs">Total Amount</span>
                                        <span className="text-2xl font-black text-slate-900 tracking-tighter">GH₵ {selectedReceipt.totalAmount}</span>
                                    </div>
                                </div>

                                <div className="bg-slate-50 p-6 rounded-2xl border border-slate-100 flex items-center justify-between">
                                    <div className="flex items-center gap-4">
                                        <div className="w-12 h-12 bg-white rounded-xl shadow-sm border border-slate-100 flex items-center justify-center">
                                            <CheckCircle2 className="w-6 h-6 text-emerald-500" />
                                        </div>
                                        <div>
                                            <p className="text-xs font-black text-slate-900 uppercase tracking-tight">Verified Purchase</p>
                                            <p className="text-[10px] text-slate-500 font-bold uppercase tracking-widest mt-0.5 opacity-60">Digitally Certified by FLA Purchase</p>
                                        </div>
                                    </div>
                                    <div className="relative w-16 h-16 bg-white p-1 rounded-lg border border-slate-100 hidden sm:block">
                                        {/* @ts-ignore */}
                                        <img
                                            src={`https://api.qrserver.com/v1/create-qr-code/?size=150x150&data=${encodeURIComponent(isHydrated ? window.location.origin + '/track/' + selectedReceipt._id : '')}`}
                                            alt="receipt qr"
                                            className="w-full h-full"
                                        />
                                    </div>
                                </div>

                                <div className="mt-10 text-center">
                                    <p className="text-[9px] font-black text-slate-300 uppercase tracking-[0.3em]">Thank you for supporting authentic fashion</p>
                                </div>
                            </div>

                            {/* Modal Footer (No Print) */}
                            <div className="p-8 bg-slate-50 border-t border-slate-100 flex gap-4 no-print">
                                <button onClick={() => setSelectedReceipt(null)} className="flex-1 py-4 bg-white text-slate-500 border border-slate-200 rounded-full font-bold text-xs uppercase tracking-widest hover:bg-white hover:border-slate-300 transition-all active:scale-95">
                                    Close
                                </button>
                                <button
                                    onClick={() => window.print()}
                                    className="flex-1 py-4 bg-slate-900 text-white rounded-full font-bold text-xs uppercase tracking-widest flex items-center justify-center gap-2 hover:bg-slate-800 transition-all shadow-xl shadow-slate-900/20 active:scale-95"
                                >
                                    <Printer className="w-4 h-4" /> Print Receipt
                                </button>
                            </div>
                        </div>

                        <style jsx global>{`
                            @media print {
                                body > *:not(.fixed) { display: none !important; }
                                .fixed:not(:has(#printable-receipt)) { display: none !important; }
                                .fixed:has(#printable-receipt) { position: absolute !important; inset: 0 !important; background: white !important; }
                                .no-print { display: none !important; }
                                #printable-receipt { 
                                    visibility: visible !important;
                                    position: absolute !important;
                                    left: 0 !important;
                                    top: 0 !important;
                                    width: 100% !important;
                                    padding: 40px !important;
                                }
                            }
                        `}</style>
                    </div>
                )
                }

                {/* Mobile Bottom Float Action */}
                <div className="md:hidden fixed bottom-6 left-1/2 -translate-x-1/2 z-[100] w-max">
                    <div className="bg-slate-900/95 backdrop-blur-2xl border border-white/10 p-2 rounded-full shadow-[0_20px_50px_rgba(0,0,0,0.3)] flex gap-1 items-center">
                        {sidebarItems.slice(0, 4).map((item) => (
                            <button
                                key={item.id}
                                onClick={() => setActiveSection(item.id as DashboardSection)}
                                className={`h-12 flex items-center justify-center transition-all duration-500 rounded-full gap-2 ${activeSection === item.id
                                    ? 'bg-brand-lemon text-slate-900 px-6 shadow-lg shadow-brand-lemon/20'
                                    : 'text-slate-400 px-4'
                                    }`}
                            >
                                <item.icon className={`w-5 h-5 ${activeSection === item.id ? 'scale-110' : ''}`} />
                                {activeSection === item.id && (
                                    <span className="text-[10px] font-black uppercase tracking-widest whitespace-nowrap animate-in slide-in-from-left-2 duration-300">
                                        {item.label}
                                    </span>
                                )}
                            </button>
                        ))}
                    </div>
                </div>
            </div>
        </main>
    );
}
