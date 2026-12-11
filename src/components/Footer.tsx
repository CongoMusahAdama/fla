import Link from 'next/link';
import Image from 'next/image';

export default function Footer() {
    return (
        <footer className="bg-black text-white py-8 md:py-16 border-t border-white/10">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                <div className="grid grid-cols-2 md:grid-cols-4 gap-x-6 gap-y-6 md:gap-12 mb-6 md:mb-12">
                    <div className="col-span-2 md:col-span-1">
                        <Link href="/" className="inline-block mb-2 md:mb-4">
                            <Image 
                                src="/logo.jpeg" 
                                alt="FLA Logo" 
                                width={60} 
                                height={60} 
                                className="h-10 w-auto object-contain rounded-2xl shadow-xl shadow-white/5"
                            />
                        </Link>
                        <p className="text-slate-400 text-xs md:text-sm leading-relaxed">
                            Exclusive lifestyle designs for the modern era. We combine authentic craftsmanship with real-time delivery and marketplace technology.
                        </p>
                    </div>
                    <div>
                        <h4 className="font-heading font-bold text-white mb-2 md:mb-4 uppercase text-xs tracking-widest">Shop</h4>
                        <ul className="space-y-1.5 md:space-y-2 text-sm text-slate-400">
                            <li><Link href="/?#top-picks" className="hover:text-white transition-colors cursor-pointer">New Arrivals</Link></li>
                            <li><Link href="/shop" className="hover:text-white transition-colors cursor-pointer">Men</Link></li>
                            <li><Link href="/shop" className="hover:text-white transition-colors cursor-pointer">Women</Link></li>
                            <li><Link href="/shop" className="hover:text-white transition-colors cursor-pointer">Accessories</Link></li>
                        </ul>
                    </div>
                    <div>
                        <h4 className="font-heading font-bold text-white mb-2 md:mb-4 uppercase text-xs tracking-widest">Company</h4>
                        <ul className="space-y-1.5 md:space-y-2 text-sm text-slate-400">
                            <li><Link href="/about" className="hover:text-white transition-colors cursor-pointer">Our Story</Link></li>
                            <li><Link href="/#process" className="hover:text-white transition-colors cursor-pointer">Sustainability</Link></li>
                            <li><Link href="/#process" className="hover:text-white transition-colors cursor-pointer">Careers</Link></li>
                            <li><Link href="/referee" className="hover:text-white transition-colors cursor-pointer">Become a Referral Partner</Link></li>
                            <li><Link href="/#process" className="hover:text-white transition-colors cursor-pointer">Terms & Conditions</Link></li>
                        </ul>
                    </div>
                    <div className="col-span-2 md:col-span-1">
                        <h4 className="font-heading font-bold text-white mb-2 md:mb-4 uppercase text-xs tracking-widest">Newsletter</h4>
                        <p className="text-slate-400 text-xs md:text-sm mb-2 md:mb-4">Subscribe for early access to new collections.</p>
                        <div className="flex gap-2">
                            <input
                                type="email"
                                placeholder="Email address"
                                className="flex-1 px-4 py-2 bg-white/5 border border-white/10 rounded-2xl focus:outline-none focus:border-white text-sm text-white placeholder:text-slate-500"
                            />
                            <button className="bg-white text-slate-900 px-4 py-2 rounded-2xl text-sm font-bold hover:bg-slate-200 transition-colors cursor-pointer">
                                Join
                            </button>
                        </div>
                    </div>
                </div>
                <div className="border-t border-white/10 pt-4 md:pt-8 flex flex-col md:flex-row justify-between items-center gap-3 md:gap-4">
                    <div className="flex flex-col gap-1">
                        <p className="text-slate-500 text-[10px] uppercase tracking-widest font-bold">
                            &copy; {new Date().getFullYear()} FLA Purchase Marketplace. All rights reserved.
                        </p>
                        <p className="text-slate-700 text-[8px] uppercase tracking-[0.2em] font-black">
                            All brand images and visual assets are copyright to their respective owners.
                        </p>
                    </div>
                    <div className="flex gap-6">
                        {/* Social Icons Placeholder */}
                        <div className="w-4 h-4 bg-slate-800 rounded-2xl hover:bg-white transition-colors cursor-pointer"></div>
                        <div className="w-4 h-4 bg-slate-800 rounded-2xl hover:bg-white transition-colors cursor-pointer"></div>
                        <div className="w-4 h-4 bg-slate-800 rounded-2xl hover:bg-white transition-colors cursor-pointer"></div>
                    </div>
                </div>
            </div>
        </footer>
    );
}
