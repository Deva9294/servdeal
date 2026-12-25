import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "About",
  description: "Learn how ServDeal connects customers with local service professionals in Rehti and Sehore, Madhya Pradesh.",
  keywords: "about ServDeal, local home services, Rehti, Sehore, Madhya Pradesh",
};

export default function AboutPage() {
  return (
    <main className="flex-1">
      <section className="bg-gradient-to-br from-primary/5 to-secondary/5 py-16 md:py-24">
        <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8">
          <div className="text-center">
            <h1 className="text-4xl md:text-5xl lg:text-6xl font-bold text-secondary mb-6">About <span className="text-primary">ServDeal</span></h1>
            <p className="text-xl text-gray-600 leading-relaxed">Building trust, one service at a time. Our mission is to connect customers with local professionals through clear information and convenient booking.</p>
          </div>
        </div>
      </section>
      <section className="py-16 md:py-20">
        <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8">
          <div className="space-y-12">
            <div>
              <h2 className="text-3xl md:text-4xl font-bold text-secondary mb-6">Our Story</h2>
              <p className="text-lg text-gray-700 leading-relaxed mb-4">ServDeal was founded with a simple belief: finding reliable service professionals should be easy, transparent, and trustworthy. Founded by Ravi Pradhan, ServDeal is being built to make finding and booking local service professionals easier, clearer, and more convenient.</p>
              <p className="text-lg text-gray-700 leading-relaxed">The platform brings customers and service professionals together across a growing catalogue of service categories, with availability checked for each customer&apos;s area.</p>
            </div>
            <div>
              <h2 className="text-3xl md:text-4xl font-bold text-secondary mb-6">Our Mission</h2>
              <p className="text-lg text-gray-700 leading-relaxed">To create a transparent, secure, and customer-focused platform that supports both customers and service professionals.</p>
            </div>
            <div>
              <h2 className="text-3xl md:text-4xl font-bold text-secondary mb-6">Our Values</h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                <div className="p-6 bg-white border border-gray-200 rounded-lg"><h3 className="text-xl font-bold text-primary mb-2">Trust</h3><p className="text-gray-600">Clear provider profiles and verification processes help customers make informed choices.</p></div>
                <div className="p-6 bg-white border border-gray-200 rounded-lg"><h3 className="text-xl font-bold text-primary mb-2">Quality</h3><p className="text-gray-600">We aim to make service expectations and communication clear.</p></div>
                <div className="p-6 bg-white border border-gray-200 rounded-lg"><h3 className="text-xl font-bold text-primary mb-2">Transparency</h3><p className="text-gray-600">Service information and provider quotes should be clear before a booking is confirmed.</p></div>
                <div className="p-6 bg-white border border-gray-200 rounded-lg"><h3 className="text-xl font-bold text-primary mb-2">Innovation</h3><p className="text-gray-600">Technology helps make local services easier to discover and manage.</p></div>
              </div>
            </div>
          </div>
        </div>
      </section>
      <section className="bg-secondary text-white py-16">
        <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8 text-center">
          <h2 className="text-3xl md:text-4xl font-bold mb-6">Looking for a local service?</h2>
          <p className="text-lg text-gray-100 mb-8">Browse services and check availability in your area.</p>
          <Link href="/services" className="inline-block px-8 py-4 bg-primary hover:bg-primary-dark text-white font-semibold rounded-lg transition-colors">Browse Services</Link>
        </div>
      </section>
    </main>
  );
}
