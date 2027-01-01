import type { S } from 'services/api/types';

import { api, buildV1Url, LIST_TAG } from '..';

export type WildcardRecordDTO = S['WildcardRecordDTO'];
type WildcardWithoutId = S['WildcardWithoutId'];

const buildWildcardsUrl = (path: string = '') => buildV1Url(`wildcards/${path}`);

const invalidatesTags = [{ type: 'Wildcard' as const, id: LIST_TAG }];

/** Creates a wildcard, or overwrites the one with the given id. */
const buildSaveRequest = ({ id, ...body }: WildcardWithoutId & { id?: string }) =>
  id === undefined
    ? { url: buildWildcardsUrl(), method: 'POST', body }
    : { url: buildWildcardsUrl(id), method: 'PATCH', body };

const wildcardsApi = api.injectEndpoints({
  endpoints: (build) => ({
    listWildcards: build.query<WildcardRecordDTO[], void>({
      query: () => ({ url: buildWildcardsUrl() }),
      providesTags: ['FetchOnReconnect', ...invalidatesTags],
    }),
    saveWildcard: build.mutation<WildcardRecordDTO, WildcardWithoutId & { id?: string }>({
      query: buildSaveRequest,
      invalidatesTags,
    }),
    /** Saves many wildcards, then refreshes the list once. Reports the names that could not be saved. */
    importWildcards: build.mutation<{ failed: string[] }, (WildcardWithoutId & { id?: string })[]>({
      queryFn: async (wildcards, _api, _extraOptions, baseQuery) => {
        const failed: string[] = [];
        for (const wildcard of wildcards) {
          const { error } = await baseQuery(buildSaveRequest(wildcard));
          if (error) {
            failed.push(wildcard.name);
          }
        }
        return { data: { failed } };
      },
      invalidatesTags,
    }),
    deleteWildcard: build.mutation<void, string>({
      query: (id) => ({ url: buildWildcardsUrl(id), method: 'DELETE' }),
      invalidatesTags,
    }),
  }),
});

export const { useListWildcardsQuery, useSaveWildcardMutation, useImportWildcardsMutation, useDeleteWildcardMutation } =
  wildcardsApi;
