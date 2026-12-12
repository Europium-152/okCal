import React, { useState } from 'react';
import {
  FlatList,
  Modal,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Colors } from '@/constants/colors';
import { keyboardScrollProps, searchInputProps } from '@/constants/keyboard';
import { OFFSearchRegion } from '@/types';
import { filterCountries, WORLDWIDE_REGION } from '@/utils/offRegion';

interface CountryPickerModalProps {
  visible: boolean;
  selected: OFFSearchRegion;
  onSelect: (region: OFFSearchRegion) => void;
  onClose: () => void;
}

export default function CountryPickerModal({
  visible,
  selected,
  onSelect,
  onClose,
}: CountryPickerModalProps) {
  const [search, setSearch] = useState('');

  // Clear the search on the way out so each visit starts with the full list
  const handleClose = () => {
    setSearch('');
    onClose();
  };
  const handleSelect = (region: OFFSearchRegion) => {
    setSearch('');
    onSelect(region);
  };

  const countries = filterCountries(search).map((country) => ({
    region: country.tag,
    name: country.name,
  }));
  // Worldwide stays pinned on top until the user starts searching for a country
  const options = search.trim()
    ? countries
    : [{ region: WORLDWIDE_REGION, name: 'Worldwide' }, ...countries];

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={handleClose}>
      <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
        <View style={styles.header}>
          <Text style={styles.title}>Search Region</Text>
          <TouchableOpacity
            onPress={handleClose}
            style={styles.closeButton}
            accessibilityRole="button"
            accessibilityLabel="Close"
          >
            <Ionicons name="close" size={24} color={Colors.textSecondary} />
          </TouchableOpacity>
        </View>

        <View style={styles.searchContainer}>
          <Ionicons name="search" size={20} color={Colors.textSecondary} />
          <TextInput
            style={styles.searchInput}
            placeholder="Search countries..."
            placeholderTextColor={Colors.inputPlaceholder}
            value={search}
            onChangeText={setSearch}
            {...searchInputProps}
          />
          {search.length > 0 && (
            <TouchableOpacity
              onPress={() => setSearch('')}
              accessibilityRole="button"
              accessibilityLabel="Clear search"
            >
              <Ionicons name="close-circle" size={20} color={Colors.textSecondary} />
            </TouchableOpacity>
          )}
        </View>

        <FlatList
          data={options}
          keyExtractor={(option) => option.region}
          renderItem={({ item }) => {
            const isSelected = item.region === selected;
            return (
              <TouchableOpacity
                style={styles.row}
                onPress={() => handleSelect(item.region)}
                accessibilityRole="button"
                accessibilityState={{ selected: isSelected }}
              >
                <Text style={[styles.rowText, isSelected && styles.rowTextSelected]}>
                  {item.name}
                </Text>
                {isSelected && <Ionicons name="checkmark" size={22} color={Colors.primary} />}
              </TouchableOpacity>
            );
          }}
          ListEmptyComponent={<Text style={styles.emptyText}>No matching countries</Text>}
          {...keyboardScrollProps}
        />
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.surface,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 12,
  },
  title: {
    fontSize: 20,
    fontWeight: 'bold',
    color: Colors.text,
  },
  closeButton: {
    padding: 4,
  },
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginHorizontal: 20,
    marginBottom: 8,
    paddingHorizontal: 12,
    backgroundColor: Colors.inputBackground,
    borderWidth: 1,
    borderColor: Colors.inputBorder,
    borderRadius: 8,
  },
  searchInput: {
    flex: 1,
    paddingVertical: 12,
    fontSize: 16,
    color: Colors.inputText,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    minHeight: 48,
    paddingVertical: 12,
    marginHorizontal: 20,
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderLight,
  },
  rowText: {
    flex: 1,
    fontSize: 16,
    color: Colors.text,
  },
  rowTextSelected: {
    color: Colors.primary,
    fontWeight: '600',
  },
  emptyText: {
    textAlign: 'center',
    marginTop: 32,
    fontSize: 14,
    color: Colors.textTertiary,
  },
});
