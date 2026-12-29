import i18next from "i18next";
import Backend from "i18next-http-backend";
import { initReactI18next } from "react-i18next";
import commonEN from "./en/common.json";
// import commonFR from "./fr/common.json";
import pageEN from "./en/page.json";

// import pageFR from "./fr/page.json";

const resources = {
	en: {
		common: commonEN,
		page: pageEN,
	},
	// fr: {
	// 	common: commonFR,
	// 	page: pageFR,
	// },
};

void i18next
	.use(Backend)
	// .use(LanguageDetector)
	.use(initReactI18next)
	.init({
		fallbackLng: "en",
		debug: true,
		interpolation: {
			escapeValue: false,
		},
		resources,
	});

export default i18next;
