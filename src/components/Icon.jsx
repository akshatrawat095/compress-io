import React from 'react';
import { motion } from 'framer-motion';

const pathVariants = {
  hidden: { pathLength: 0, opacity: 0 },
  visible: { 
    pathLength: 1, 
    opacity: 1,
    transition: { duration: 0.8, ease: "easeInOut" }
  }
};

const solidVariants = {
  hidden: { opacity: 0, scale: 0.92 },
  visible: {
    opacity: 1,
    scale: 1,
    transition: { duration: 0.45, ease: "easeOut" }
  }
};

const icons = {
  compressLogo: (
    <>
      <motion.path d="M3 7.5 6 12l-3 4.5" variants={pathVariants} />
      <motion.path d="M21 7.5 18 12l3 4.5" variants={pathVariants} />
      <motion.circle cx="12" cy="12" r="3.7" variants={pathVariants} />
      <motion.path d="M12 9.4v5.2" variants={pathVariants} />
    </>
  ),
  zap: <motion.path d="M4 14l9-10V10h7l-9 10V14H4z" variants={pathVariants} />,
  sparkles: (
    <>
      <motion.path d="M12 3v1" variants={pathVariants} />
      <motion.path d="M12 20v1" variants={pathVariants} />
      <motion.path d="M4 12H3" variants={pathVariants} />
      <motion.path d="M20 12h1" variants={pathVariants} />
      <motion.path d="M5.6 5.6l.7.7" variants={pathVariants} />
      <motion.path d="M17.7 17.7l.7.7" variants={pathVariants} />
      <motion.path d="M5.6 18.4l.7-.7" variants={pathVariants} />
      <motion.path d="M17.7 6.3l.7-.7" variants={pathVariants} />
    </>
  ),
  plus: <motion.path d="M12 5v14M5 12h14" variants={pathVariants} />,
  folder: <motion.path d="M4 20h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.93a2 2 0 0 1-1.66-.9l-.82-1.2A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13c0 1.1.9 2 2 2z" variants={pathVariants} />,
  cog: (
    <>
      <motion.circle cx="12" cy="12" r="3" variants={pathVariants} />
      <motion.path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1V15a2 2 0 0 1-2-2 2 2 0 0 1 2-2v-.09A1.65 1.65 0 0 0 5 8.6a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2v.09a1.65 1.65 0 0 0-1.51 1z" variants={pathVariants} />
    </>
  ),
  play: <motion.polygon points="5 3 19 12 5 21 5 3" variants={pathVariants} />,
  square: <motion.rect width="18" height="18" x="3" y="3" rx="2" variants={pathVariants} />,
  terminal: (
    <>
      <motion.polyline points="4 17 10 11 4 5" variants={pathVariants} />
      <motion.line x1="12" x2="20" y1="19" y2="19" variants={pathVariants} />
    </>
  ),
  cpu: (
    <>
      <motion.rect width="16" height="16" x="4" y="4" rx="2" variants={pathVariants} />
      <motion.path d="M9 9h6v6H9zM15 2v2M15 20v2M2 15h2M20 15h2M2 9h2M20 9h2M9 2v2M9 20v2" variants={pathVariants} />
    </>
  ),
  maximize: <motion.path d="M8 3H5a2 2 0 0 0-2 2v3M21 8V5a2 2 0 0 0-2-2h-3M3 16v3a2 2 0 0 0 2 2h3M16 21h3a2 2 0 0 0 2-2v-3" variants={pathVariants} />,
  chevronDown: <motion.polyline points="6 9 12 15 18 9" variants={pathVariants} />,
  trash: (
    <>
      <motion.path d="M3 6h18" variants={pathVariants} />
      <motion.path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" variants={pathVariants} />
      <motion.line x1="10" y1="11" x2="10" y2="17" variants={pathVariants} />
      <motion.line x1="14" y1="11" x2="14" y2="17" variants={pathVariants} />
    </>
  ),
  info: (
    <>
      <motion.circle cx="12" cy="12" r="10" variants={pathVariants} />
      <motion.path d="M12 16v-4M12 8h.01" variants={pathVariants} />
    </>
  ),
  download: (
    <>
      <motion.path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4L7 10l5 5 5-5 4 5z" variants={pathVariants} />
      <motion.polyline points="7 10 12 15 17 10" variants={pathVariants} />
      <motion.line x1="12" x2="12" y1="15" y2="3" variants={pathVariants} />
    </>
  ),
  studioUpload: (
    <>
      <motion.path d="M12 5v11" variants={pathVariants} />
      <motion.path d="m17 11-5 5-5-5" variants={pathVariants} />
      <motion.path d="M4 21h16" variants={pathVariants} />
    </>
  ),
  film: (
    <>
      <motion.rect width="18" height="18" x="3" y="3" rx="2" ry="2" variants={pathVariants} />
      <motion.path d="M7 3v18" variants={pathVariants} />
      <motion.path d="M17 3v18" variants={pathVariants} />
      <motion.path d="M3 7h4" variants={pathVariants} />
      <motion.path d="M3 12h4" variants={pathVariants} />
      <motion.path d="M3 17h4" variants={pathVariants} />
      <motion.path d="M17 7h4" variants={pathVariants} />
      <motion.path d="M17 12h4" variants={pathVariants} />
      <motion.path d="M17 17h4" variants={pathVariants} />
    </>
  ),
  image: (
    <>
      <motion.rect width="18" height="18" x="3" y="3" rx="2" ry="2" variants={pathVariants} />
      <motion.circle cx="9" cy="9" r="2" variants={pathVariants} />
      <motion.path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21" variants={pathVariants} />
    </>
  ),
  check: <motion.polyline points="20 6 9 17 4 12" variants={pathVariants} />,
  x: <motion.path d="M18 6 6 18M6 6l12 12" variants={pathVariants} />,
  moon: <motion.path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" variants={pathVariants} />,
  sun: (
    <>
      <motion.circle cx="12" cy="12" r="4" variants={pathVariants} />
      <motion.path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" variants={pathVariants} />
    </>
  )
};

const extraIcons = {
  user: (
    <>
      <motion.path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" variants={pathVariants} />
      <motion.circle cx="12" cy="7" r="4" variants={pathVariants} />
    </>
  ),
  layers: (
    <>
      <motion.path d="m12 2 10 5-10 5-10-5 10-5z" variants={pathVariants} />
      <motion.path d="m2 12 10 5 10-5" variants={pathVariants} />
      <motion.path d="m2 17 10 5 10-5" variants={pathVariants} />
    </>
  ),
  wind: (
    <>
      <motion.path d="M12.8 17.5a2.5 2.5 0 1 1-2.3-3.5h7.5" variants={pathVariants} />
      <motion.path d="M14.7 4.5a2.5 2.5 0 1 0-2.2 3.5H20" variants={pathVariants} />
      <motion.path d="M8 11h11.7" variants={pathVariants} />
    </>
  ),
  music: (
    <>
      <motion.path d="M9 18V5l12-2v13" variants={pathVariants} />
      <motion.circle cx="6" cy="18" r="3" variants={pathVariants} />
      <motion.circle cx="18" cy="16" r="3" variants={pathVariants} />
    </>
  ),
  shield: (
    <motion.path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" variants={pathVariants} />
  ),
  externalLink: (
    <>
      <motion.path d="M15 3h6v6" variants={pathVariants} />
      <motion.path d="M10 14 21 3" variants={pathVariants} />
      <motion.path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" variants={pathVariants} />
    </>
  ),
  github: (
    <motion.path
      fill="currentColor"
      stroke="none"
      variants={solidVariants}
      d="M10.226 17.284c-2.965-.36-5.054-2.493-5.054-5.256 0-1.123.404-2.336 1.078-3.144-.292-.741-.247-2.314.09-2.965.898-.112 2.111.36 2.83 1.01.853-.269 1.752-.404 2.853-.404 1.1 0 1.999.135 2.807.382.696-.629 1.932-1.1 2.83-.988.315.606.36 2.179.067 2.942.72.854 1.101 2 1.101 3.167 0 2.763-2.089 4.852-5.098 5.234.763.494 1.28 1.572 1.28 2.807v2.336c0 .674.561 1.056 1.235.786 4.066-1.55 7.255-5.615 7.255-10.646C23.5 6.188 18.334 1 11.978 1 5.62 1 .5 6.188.5 12.545c0 4.986 3.167 9.12 7.435 10.669.606.225 1.19-.18 1.19-.786V20.63a2.9 2.9 0 0 1-1.078.224c-1.483 0-2.359-.808-2.987-2.313-.247-.607-.517-.966-1.034-1.033-.27-.023-.359-.135-.359-.27 0-.27.45-.471.898-.471.652 0 1.213.404 1.797 1.235.45.651.921.943 1.483.943.561 0 .92-.202 1.437-.719.382-.381.674-.718.944-.943"
    />
  ),
  license: (
    <motion.path
      fill="currentColor"
      stroke="none"
      variants={solidVariants}
      d="M12.75 2.75V4.5h1.975c.351 0 .694.106.984.303l1.697 1.154c.041.028.09.043.14.043h4.102a.75.75 0 0 1 0 1.5H20.07l3.366 7.68a.749.749 0 0 1-.23.896c-.1.074-.203.143-.31.206a6.296 6.296 0 0 1-.79.399 7.349 7.349 0 0 1-2.856.569 7.343 7.343 0 0 1-2.855-.568 6.205 6.205 0 0 1-.79-.4 3.205 3.205 0 0 1-.307-.202l-.005-.004a.749.749 0 0 1-.23-.896l3.368-7.68h-.886c-.351 0-.694-.106-.984-.303l-1.697-1.154a.246.246 0 0 0-.14-.043H12.75v14.5h4.487a.75.75 0 0 1 0 1.5H6.763a.75.75 0 0 1 0-1.5h4.487V6H9.275a.249.249 0 0 0-.14.043L7.439 7.197c-.29.197-.633.303-.984.303h-.886l3.368 7.68a.75.75 0 0 1-.209.878c-.08.065-.16.126-.31.223a6.077 6.077 0 0 1-.792.433 6.924 6.924 0 0 1-2.876.62 6.913 6.913 0 0 1-2.876-.62 6.077 6.077 0 0 1-.792-.433 3.483 3.483 0 0 1-.309-.221.762.762 0 0 1-.21-.88L3.93 7.5H2.353a.75.75 0 0 1 0-1.5h4.102c.05 0 .099-.015.141-.043l1.695-1.154c.29-.198.634-.303.985-.303h1.974V2.75a.75.75 0 0 1 1.5 0ZM2.193 15.198a5.414 5.414 0 0 0 2.557.635 5.414 5.414 0 0 0 2.557-.635L4.75 9.368Zm14.51-.024c.082.04.174.083.275.126.53.223 1.305.45 2.272.45a5.847 5.847 0 0 0 2.547-.576L19.25 9.367Z"
    />
  ),
  xSocial: (
    <motion.path
      fill="currentColor"
      stroke="none"
      variants={solidVariants}
      d="M14.234 10.162 22.977 0h-2.072l-7.591 8.824L7.251 0H.258l9.168 13.343L.258 24H2.33l8.016-9.318L16.749 24h6.993zm-2.837 3.299-.929-1.329L3.076 1.56h3.182l5.965 8.532.929 1.329 7.754 11.09h-3.182z"
    />
  )
};

Object.assign(icons, extraIcons);

const Icon = ({ name, className = "", stroke = 2 }) => {
  return (
    <svg 
      xmlns="http://www.w3.org/2000/svg" 
      viewBox="0 0 24 24" 
      fill="none" 
      stroke="currentColor" 
      strokeWidth={stroke} 
      strokeLinecap="round" 
      strokeLinejoin="round" 
      className={className}
    >
      <motion.g
        key={name}
        initial="hidden"
        animate="visible"
        variants={{ visible: { transition: { staggerChildren: 0.05 } } }}
      >
        {icons[name] || <motion.path d="M12 12h.01" variants={pathVariants} />}
      </motion.g>
    </svg>
  );
};

export default Icon;
