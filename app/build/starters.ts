import { CalendarDays, ShoppingBag, Store, PanelsTopLeft, Utensils, House, Presentation, Coffee } from "lucide-react";

export const starters = [
  ["Online store", ShoppingBag, "Create a responsive online store for a home goods brand. Include product categories, a gallery and a shopping bag preview."],
  ["Portfolio", PanelsTopLeft, "Build a portfolio for a designer with a featured project, case studies and a contact section."],
  ["Booking site", CalendarDays, "Build a booking website for a local studio with services, available times and a preview of the appointment request flow."],
  ["Web app", Store, "Build a web app for managing projects with a dashboard, search and filter controls, and a project detail view."],
  ["Restaurant", Utensils, "Build a mobile-first restaurant site with an illustrated seasonal menu grouped by course, dietary labels, opening hours, directions and clear reservation details. Keep contact information editable and do not invent reviews."],
   ["Property", House, "Build a property showcase with an editorial introduction, accessible property cards, price and amenities, visit information and an enquiry section. Clearly label sample listings."],
   ["Product launch", Presentation, "Build a responsive product landing page with original SVG product artwork, a benefit-led headline, feature comparisons, plans, FAQ and working links to each section. Do not invent endorsements."],
   ["Local services", Coffee, "Build a welcoming local services website with a service catalogue, areas covered, a short work gallery, process, FAQ and a contact section. Include mobile navigation and no fictional customer claims."],
 ] as const;
