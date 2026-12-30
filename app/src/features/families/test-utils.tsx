import type { QueryClient } from "@tanstack/react-query";
import { fireEvent, screen } from "@testing-library/react-native";
import type { ReactNode } from "react";

import {
  ActiveFamilyProvider,
  useHasFamily,
} from "@/features/families/active-family";
import type { Family, Member } from "@/features/families/api";
import { FamilyScreen } from "@/features/families/family-screen";
import { familyFixture, memberFixture, userFixture } from "@/testing/fixtures";
import { controlled, mockApi } from "@/testing/mock-api";
import { renderScreen } from "@/testing/render-screen";

// Shared by the tests of the family screen and of what it holds: the member
// menu and the family's actions.

export const ripleys = familyFixture({ name: "Ripley's family" });
export const ellen = memberFixture({ id: "u1", name: "Ellen", role: "admin" });
export const dallas = memberFixture({
  id: "u2",
  name: "Dallas",
  role: "member",
});
export const kane = memberFixture({ id: "u3", name: "Kane", role: "admin" });

export const renameFamily = "PATCH /families/f1";
export const deleteFamily = "DELETE /families/f1";
export const changeDallasRole = "PATCH /families/f1/members/u2";
export const removeDallas = "DELETE /families/f1/members/u2";
export const leaveFamily = "DELETE /families/f1/members/u1";

let families: Family[];
let members: Member[];

// What the API has, for a test that starts from something else, or that
// changes it behind the app's back.
export const setFamilies = (next: Family[]) => {
  families = next;
};

export const setMembers = (next: Member[]) => {
  members = next;
};

export const asMember = () => {
  setFamilies([{ ...ripleys, role: "member" }]);
};

// Call in `beforeEach`, in a file that has `jest.mock("@/api/client")`. An API
// that keeps Ellen's families and the family's members: Ellen is an admin of
// Ripley's family, with Dallas as a member. Each change waits until the test
// answers it, and is saved when it succeeds.
export const mockFamilyApi = () => {
  families = [ripleys];
  members = [ellen, dallas];
  return mockApi({
    "GET /me": () => ({ user: userFixture({ id: "u1", name: "Ellen" }) }),
    "GET /families": () => ({ families }),
    "GET /families/f1/members": () => ({ members }),
    [renameFamily]: controlled(({ body }) => {
      families = [{ ...ripleys, ...(body as Pick<Family, "name">) }];
      return { family: families[0] };
    }),
    [deleteFamily]: controlled(() => {
      families = [];
    }),
    [changeDallasRole]: controlled(({ body }) => {
      const changed = { ...dallas, ...(body as Pick<Member, "role">) };
      members = [ellen, changed];
      return { member: changed };
    }),
    [removeDallas]: controlled(() => {
      members = [ellen];
    }),
    [leaveFamily]: controlled(() => {
      families = [];
    }),
  });
};

// As the route guard does, the screen opens only once there's a family.
const BehindFamilyGuard = ({ children }: { children: ReactNode }) =>
  useHasFamily() ? children : null;

export const renderFamily = (queryClient?: QueryClient) =>
  renderScreen(
    <ActiveFamilyProvider>
      <BehindFamilyGuard>
        <FamilyScreen />
      </BehindFamilyGuard>
    </ActiveFamilyProvider>,
    { queryClient },
  );

// A row of a menu or of the screen's actions, which can't be found by role.
export const choose = (item: string) => fireEvent.press(screen.getByText(item));
