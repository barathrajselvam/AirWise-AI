/**
 * Community screen: routes between the list of neighbourhood groups (#/community)
 * and one group's page (#/community/:id).
 */

import { CommunityDetail } from './community/CommunityDetail.tsx';
import { CommunityList } from './community/CommunityList.tsx';

export function Community({ id }: { id: number | null }) {
  return id ? <CommunityDetail id={id} /> : <CommunityList />;
}
