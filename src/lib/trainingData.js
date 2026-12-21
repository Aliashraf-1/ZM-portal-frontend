export const trainingFields = [
  { id: 1, slug: "about-job", title: "About Job", icon: "briefcase", shortDesc: "Learn the role, responsibilities, and standards of a Zameen Dost property professional.", estimatedMinutes: 15 },
  { id: 2, slug: "short-mba-real-estate", title: "Short MBA in Real Estate", icon: "graduation-cap", shortDesc: "Build a practical foundation in property markets, valuation, documentation, and client service.", estimatedMinutes: 20 },
  { id: 3, slug: "our-projects", title: "Our Projects", icon: "building-2", shortDesc: "Explore the workflows behind towns, rentals, general property, and our operating program.", estimatedMinutes: 30 },
  { id: 4, slug: "sops-and-kpis", title: "SOPs and KPIs", icon: "chart-no-axes-combined", shortDesc: "Follow consistent operating procedures and understand the measures that matter.", estimatedMinutes: 20 },
  { id: 5, slug: "digital-tools-training", title: "Digital Tools Training", icon: "monitor", shortDesc: "Use the digital workflow to organize leads, listings, follow-ups, and reporting.", estimatedMinutes: 25 },
];

export const trainingCourses = {
  "about-job": {
    title: "About Job",
    heroHeading: "Your role. Your impact.",
    heroDescription: "Start with the people behind every property decision. Learn how to represent clients and Zameen Dost with care.",
    overview: "Welcome to Zameen Dost. This orientation explains the purpose of the role, how to represent clients and the company, and what a professional day-to-day workflow looks like. Start with the client's needs, keep records accurate, communicate clearly, and escalate questions rather than guessing.",
    sop: "", videos: [], images: [], estimatedMinutes: 15,
  },
  "short-mba-real-estate": {
    title: "Short MBA in Real Estate",
    heroHeading: "Understand the business of property.",
    heroDescription: "A concise, practical foundation for confident real-estate conversations and better client service.",
    overview: "A practical introduction to the real-estate business: market research, property types, pricing, due diligence, transaction documentation, negotiation, and after-sale service. Confirm legal or financial requirements with the appropriate professional for each transaction.",
    sop: "", videos: [], images: [], estimatedMinutes: 20,
  },
  "our-projects": {
    title: "Our Projects",
    heroHeading: "Explore how we work.",
    heroDescription: "Four practical playbooks for understanding projects, serving clients, and keeping each hand-off clear.",
    overview: "Explore the four operating areas in this module. Each section introduces a repeatable workflow, the information to verify, and the hand-off points where accurate records protect both the client and the business.",
    sop: "", videos: [], images: [], estimatedMinutes: 30,
    subsections: [
      { slug: "towns", title: "Towns", content: "Understand the approved master plan and phase boundaries, verify current plot details, explain confirmed amenities, and record every client enquiry and follow-up.", videos: [], images: [], sop: "", estimatedMinutes: 12 },
      { slug: "rental", title: "Rental", content: "Confirm owner authority, property condition, rent and deposit terms, included utilities, availability dates, and written agreement details before handover.", videos: [], images: [], sop: "", estimatedMinutes: 10 },
      { slug: "general-property", title: "General Property", content: "Capture the brief, verify the property identifiers, compare current market information, and arrange due diligence before any commitment.", videos: [], images: [], sop: "", estimatedMinutes: 10 },
      { slug: "program", title: "Program", content: "Set an objective, owner, and due date; record completion evidence; communicate blockers; and update the system of record.", videos: [], images: [], sop: "", estimatedMinutes: 8 },
    ],
  },
  "sops-and-kpis": {
    title: "SOPs and KPIs",
    heroHeading: "Consistency you can measure.",
    heroDescription: "Use clear procedures and responsible metrics to create reliable client experiences.",
    overview: "Standard operating procedures make important work repeatable; key performance indicators help the team spot progress and bottlenecks. Use approved checklists and review both activity and quality.",
    sop: "", videos: [], images: [], estimatedMinutes: 20,
  },
  "digital-tools-training": {
    title: "Digital Tools Training",
    heroHeading: "Make the tools work for you.",
    heroDescription: "Practice a clean digital workflow that keeps leads, property details, and follow-ups organized.",
    overview: "Practice entering complete lead and property information, setting follow-up reminders, keeping notes professional, and using shared reports. Never store client credentials or sensitive documents in an unapproved location.",
    sop: "", videos: [], images: [], estimatedMinutes: 25,
  },
};
