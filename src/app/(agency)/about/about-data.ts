export const about = {
  heading: "Meet the SparkLab Studio.",
  description: "SparkLab is a Bangladesh-based creative technology and AI automation studio, working with clients worldwide since 2020.",
  principles: [
    {
      title: "What We Build",
      copy: "We build websites, web and mobile apps, custom software, and AI tools that automate business tasks.",
      link: { href: "/services", label: "Explore our services" },
    },
    { title: "What We Value", copy: "We design around the tasks people need to complete, whether they are customers using a website or a team working with an internal tool.", link: null },
  ],
  process: [
    { title: "Discover", copy: "Understand what your team and customers need.", link: null },
    { title: "Design", copy: "Plan how the product will look and work.", link: null },
    { title: "Build", copy: "Develop and test the product.", link: null },
    {
      title: "Improve",
      copy: "Use feedback to improve the product.",
      link: { href: "/approach", label: "See our approach" },
    },
  ],
} as const;
