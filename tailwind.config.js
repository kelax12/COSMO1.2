/** @type {import('tailwindcss').Config} */
export default {
	darkMode: ["class"],
	content: [
		"./pages/**/*.{ts,tsx}",
		"./components/**/*.{ts,tsx}",
		"./app/**/*.{ts,tsx}",
		"./src/**/*.{ts,tsx}",
		"./index.html",
	],
	// Écrites `task-priority-${n}` dans le code : sans cette liste, le build retire leurs règles claires.
	safelist: [1, 2, 3, 4, 5].map((n) => `task-priority-${n}`),
	prefix: "",
	theme: {
		container: {
			center: true,
			padding: '2rem',
			screens: {
				'2xl': '1400px'
			}
		},
		extend: {
			screens: {
				xs: '480px',
			},
			// ── Design system MOBILE (cf. docs/MOBILE.md) ──
			// Échelle fermée à 6 crans, adossée aux tokens CSS de src/index.css.
			// Utiliser `text-display/title/headline/body/label/caption` sur mobile
			// plutôt que `text-[Npx]` : c'est ce qui garantit la cohérence.
			fontSize: {
				hero: ['var(--t-hero)', { lineHeight: '1.02', letterSpacing: '-0.045em' }],
				display: ['var(--t-display)', { lineHeight: '1.15', letterSpacing: '-0.02em' }],
				title: ['var(--t-title)', { lineHeight: '1.25', letterSpacing: '-0.015em' }],
				headline: ['var(--t-headline)', { lineHeight: '1.3', letterSpacing: '-0.01em' }],
				body: ['var(--t-body)', { lineHeight: '1.45' }],
				label: ['var(--t-label)', { lineHeight: '1.35' }],
				caption: ['var(--t-caption)', { lineHeight: '1.3' }],
			},
			spacing: {
				gutter: 'var(--gutter)',
				row: 'var(--gap-row)',
				section: 'var(--gap-section)',
				touch: 'var(--touch-min)',
			},
			minHeight: {
				touch: 'var(--touch-min)',
			},
			minWidth: {
				touch: 'var(--touch-min)',
			},
			borderColor: {
				DEFAULT: 'hsl(var(--border))',
			},
			colors: {
				// Hero de la landing ENTREPRISE (maquette 124, 2026-09-23) : cinq
				// couleurs nommées. Le cyan n'a que deux rôles, la lumière et le CTA.
				// Bleu COSMO (#1F6FEB plein, choisi par Axel le 2026-11-22 ; #58A6FF pour le texte),
				// seul bleu de la landing entreprise ; remplace l'ancien cyan.
				cosmo: {
					100: '#CAE8FF',
					200: '#A5D6FF',
					300: '#58A6FF',
					400: '#1F6FEB',
					500: '#1A5FD0',
					700: '#1158C7',
				},
				ent: {
					nuit: '#161719', // fond : graphite des sections (thème Gris)
					faisceau: '#1F6FEB', // lumière + CTA : bleu de l'app (thème Gris, accent-solid)
					lune: '#EDF2F7', // titres, texte appuyé
					brume: '#8B96A8', // texte courant : 6,5:1 sur la nuit
					acier: '#1A1F27', // chrome des fenêtres
				},
				border: 'hsl(var(--border))',
				input: 'hsl(var(--input))',
				ring: 'hsl(var(--ring))',
				background: 'hsl(var(--background))',
				foreground: 'hsl(var(--foreground))',
				primary: {
					DEFAULT: 'hsl(var(--primary))',
					foreground: 'hsl(var(--primary-foreground))',
				},
				secondary: {
					DEFAULT: 'hsl(var(--secondary))',
					foreground: 'hsl(var(--secondary-foreground))',
				},
				destructive: {
					DEFAULT: 'hsl(var(--destructive))',
					foreground: 'hsl(var(--destructive-foreground))'
				},
				muted: {
					DEFAULT: 'hsl(var(--muted))',
					foreground: 'hsl(var(--muted-foreground))'
				},
				accent: {
					DEFAULT: 'hsl(var(--accent))',
					foreground: 'hsl(var(--accent-foreground))',
				},
				popover: {
					DEFAULT: 'hsl(var(--popover))',
					foreground: 'hsl(var(--popover-foreground))'
				},
				card: {
					DEFAULT: 'hsl(var(--card))',
					foreground: 'hsl(var(--card-foreground))'
				},
				'accent-solid': 'hsl(var(--accent-solid))',
				'border-strong': 'rgb(var(--color-border-strong))',
				'border-muted': 'rgb(var(--color-border-muted))',
				sidebar: {
					DEFAULT: 'hsl(var(--sidebar-background))',
					foreground: 'hsl(var(--sidebar-foreground))',
					primary: 'hsl(var(--sidebar-primary))',
					'primary-foreground': 'hsl(var(--sidebar-primary-foreground))',
					accent: 'hsl(var(--sidebar-accent))',
					'accent-foreground': 'hsl(var(--sidebar-accent-foreground))',
					border: 'hsl(var(--sidebar-border))',
					ring: 'hsl(var(--sidebar-ring))'
				}
			},
			borderRadius: {
				lg: 'var(--radius)',
				md: 'calc(var(--radius) - 2px)',
				sm: 'calc(var(--radius) - 4px)',
				// Rayons du design system mobile
				row: 'var(--r-row)',
				card: 'var(--r-card)',
				sheet: 'var(--r-sheet)'
			},
			fontFamily: {
				sans: ['Inter', 'system-ui', 'sans-serif'],
				// Titre du hero ENTREPRISE uniquement. Auto-hébergée (CSP
				// `font-src 'self'`), cf. `src/index.css` § polices d'affichage.
				// Titre du hero PERSO. Auto-hébergée, cf. `src/index.css`.
				hero: ['"Albert Sans"', 'Inter', 'system-ui', 'sans-serif'],
				display: ['"Instrument Serif"', 'Georgia', '"Times New Roman"', 'serif'],
				// Petites mentions « données » du même hero (réassurance, adresses).
				data: ['"Geist Mono"', 'ui-monospace', 'SFMono-Regular', 'Menlo', 'monospace'],
			},
			boxShadow: {
				'sm': '0 1px 2px 0 rgba(0, 0, 0, 0.05)',
				DEFAULT: '0 1px 3px 0 rgba(0, 0, 0, 0.1), 0 1px 2px 0 rgba(0, 0, 0, 0.06)',
				'md': '0 4px 6px -1px rgba(0, 0, 0, 0.1), 0 2px 4px -1px rgba(0, 0, 0, 0.06)',
				'lg': '0 10px 15px -3px rgba(0, 0, 0, 0.1), 0 4px 6px -2px rgba(0, 0, 0, 0.05)',
			},
			keyframes: {
				'accordion-down': {
					from: { height: '0' },
					to: { height: 'var(--radix-accordion-content-height)' }
				},
				'accordion-up': {
					from: { height: 'var(--radix-accordion-content-height)' },
					to: { height: '0' }
				},
				'shake': {
					'0%, 100%': { transform: 'translateX(0)' },
					'15%, 55%': { transform: 'translateX(-6px)' },
					'35%, 75%': { transform: 'translateX(6px)' },
				},
				// Mode édition de l'Aperçu (widgets façon iPhone). Rotation
				// seulement : la position finale ne dépend jamais de l'animation.
				'jiggle': {
					'0%, 100%': { transform: 'rotate(-0.5deg)' },
					'50%': { transform: 'rotate(0.5deg)' },
				}
			},
			animation: {
				'accordion-down': 'accordion-down 0.2s ease-out',
				'accordion-up': 'accordion-up 0.2s ease-out',
				'shake': 'shake 0.45s cubic-bezier(0.36, 0.07, 0.19, 0.97)',
				'jiggle': 'jiggle 0.32s ease-in-out infinite'
			}
		}
	},
	plugins: [
		require("tailwindcss-animate"),
		// `noir:` — thème Noir (palette COSMO Analytics). Le thème pose `.dark` ET
		// `.noir` sur <html> : `.dark.noir` pèse une classe de plus que `dark:`,
		// et l'emporte quel que soit l'ordre des règles.
		({ addVariant }) => addVariant("noir", ".dark.noir &"),
	],
};
