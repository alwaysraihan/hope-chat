import React from 'react';
import { SearchField } from '../../ui';

/** Tappable search field that opens the Search screen (2.0 kit). */
const SearchBar = ({ onSearchPress }: { onSearchPress?: () => void }) => (
  <SearchField placeholder="Search messages and people" onPress={onSearchPress} />
);

export default SearchBar;
