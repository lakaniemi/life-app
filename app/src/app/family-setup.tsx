import { UpdateBanner } from "@/features/app-update/update-banner";
import { FamilySetupScreen } from "@/features/families/family-setup-screen";

const FamilySetupRoute = () => <FamilySetupScreen banner={<UpdateBanner />} />;

export default FamilySetupRoute;
