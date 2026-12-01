import { useTranslation } from "react-i18next";
import { HeaderStyle, NavStyle } from "./style";
import { navItem } from "../constant";
import { Box, Link } from "@mui/material";
import { Home } from "../../pages/paths";

const Header: React.FC = () => {
	const { t } = useTranslation("common");
	return (
		<Box sx={HeaderStyle}>
			<h1>
				<Link href={Home}>{t("title")}</Link>
			</h1>
			<Box sx={NavStyle}>
				{navItem.map((item, index: number) => (
					<h2 key={index} style={{ margin: "0 2.5%" }}>
						<Link href={item.link}>{t("header."+item.nav)}</Link>
					</h2>
				))}
			</Box>
		</Box>
	);
};

export default Header;