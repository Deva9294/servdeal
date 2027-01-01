import type { Metadata } from 'next';
import { LegalPage } from '@/components/content/LegalPage';

export const metadata: Metadata = { title: 'Safety Guidelines', description: 'Practical safety guidance for customers and independent service professionals using ServDeal.' };

export default function SafetyPage() {
  return (
    <LegalPage title="Safety Guidelines">
      <p>Safety is a shared responsibility. These practical guidelines can help customers and service professionals prepare for a home visit. They do not replace professional training, local safety rules or emergency services.</p>
      <h2>For Customers</h2>
      <ul>
        <li>Review the professional profile and the booking details before confirming a visit.</li>
        <li>Where an in-platform identity or verification status is shown, compare it with the person attending. Contact support if details do not match.</li>
        <li>Keep children, pets and bystanders away from tools, chemicals, electrical work and other active work areas.</li>
        <li>Secure valuables and provide safe, clear access to the work area.</li>
        <li>Do not share passwords, OTPs, UPI PINs or full payment credentials with anyone.</li>
        <li>Report suspicious conduct or a safety concern through the official ServDeal support channels.</li>
      </ul>
      <h2>For Service Professionals</h2>
      <ul>
        <li>Accept only work you are trained, equipped and legally permitted to perform.</li>
        <li>Use appropriate protective equipment and tools for the task, and follow product labels and applicable safety standards.</li>
        <li>Explain the work scope, risks, parts and any additional charges before proceeding.</li>
        <li>Do not continue work where the site is unsafe. Step away and notify the customer and platform through the available support channel.</li>
        <li>Protect customer privacy and do not photograph or share personal spaces without permission.</li>
      </ul>
      <h2>Chemicals and electrical work</h2>
      <p>Keep chemicals in their original labelled containers and follow the manufacturer instructions. Never mix cleaning products. Electrical repairs should be handled by a suitably qualified person; do not touch exposed or wet electrical equipment.</p>
      <h2>Emergencies</h2>
      <p>For immediate danger or a life-threatening emergency in India, call 112 or the relevant local emergency service first. Do not wait for an in-app response. You can contact ServDeal support after the immediate risk has been addressed.</p>
    </LegalPage>
  );
}