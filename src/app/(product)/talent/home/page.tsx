import type { Metadata } from 'next';
import { FreelancerHome } from '@/features/talent/freelancer/FreelancerHome';

export const metadata: Metadata = {
  title: 'Home',
  description: 'What needs you, your proposals, contracts and pay.',
};

export default function FreelancerHomePage() {
  return <FreelancerHome />;
}
