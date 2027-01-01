import {
  CollectionTypes,
  CollectionView,
} from "@bitwarden/common/admin-console/models/collections";
import { CollectionId, OrganizationId } from "@bitwarden/common/types/guid";

import { sharedFolderNodes } from "./pinned-shared-folder-nodes";

const ORG = "org-1" as OrganizationId;

const collection = (id: string, name: string, organizationId = ORG) =>
  new CollectionView({ id: id as CollectionId, organizationId, name });

describe("sharedFolderNodes", () => {
  it("nests folders and sorts the top level by name", () => {
    const nodes = sharedFolderNodes(ORG, [
      collection("3", "Internal"),
      collection("1", "Clients"),
      collection("2", "Clients/Cafe"),
    ]);

    expect(nodes.map((node) => node.name)).toEqual(["Clients", "Internal"]);
    expect(nodes[0].children.map((node) => node.name)).toEqual(["Cafe"]);
  });

  it("leaves out other organizations and My items", () => {
    const myItems = collection("1", "My items");
    myItems.type = CollectionTypes.DefaultUserCollection;

    const nodes = sharedFolderNodes(ORG, [
      myItems,
      collection("2", "Other", "org-2" as OrganizationId),
    ]);

    expect(nodes).toEqual([]);
  });
});
