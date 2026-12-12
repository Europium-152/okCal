import React, { useRef } from 'react';
import { View, Text, TouchableOpacity, TextInput, Image, ScrollView, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Colors } from '@/constants/colors';
import KeyboardAwareScrollView from '@/components/KeyboardAwareScrollView';
import { PhotoSource } from '@/utils/pickPhoto';

interface PhotoReviewProps {
  photoUri: string;
  source: PhotoSource;
  hint: string;
  onHintChange: (text: string) => void;
  onAnalyze: () => void;
  onReplacePhoto: () => void;
  onBack: () => void;
}

/** Shown after a photo is taken or selected: confirm it and add an optional hint before analysis. */
export default function PhotoReview({
  photoUri,
  source,
  hint,
  onHintChange,
  onAnalyze,
  onReplacePhoto,
  onBack,
}: PhotoReviewProps) {
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const hintFocused = useRef(false);

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      <KeyboardAwareScrollView
        scrollRef={scrollRef}
        contentContainerStyle={styles.content}
        // The hint card is last, so once the keyboard shrinks the viewport, scrolling to the end
        // shows all of it. iOS's own adjustment would leave the field under the pinned button.
        automaticallyAdjustKeyboardInsets={false}
        onLayout={() => {
          if (hintFocused.current) scrollRef.current?.scrollToEnd();
        }}
        footer={
          <View style={styles.footer}>
            <TouchableOpacity style={styles.analyzeButton} onPress={onAnalyze} accessibilityRole="button">
              <Ionicons name="sparkles" size={20} color={Colors.textInverse} />
              <Text style={styles.analyzeText}>Analyze with AI</Text>
            </TouchableOpacity>
          </View>
        }
      >
        <View style={styles.header}>
          <TouchableOpacity onPress={onBack} accessibilityRole="button" accessibilityLabel="Back">
            <Ionicons name="arrow-back" size={24} color={Colors.primary} />
          </TouchableOpacity>
          <Text style={styles.title}>Review Photo</Text>
          <View style={styles.headerSpacer} />
        </View>

        <Image
          source={{ uri: photoUri }}
          style={styles.photo}
          resizeMode="contain"
          accessibilityLabel="Your meal photo"
        />

        <TouchableOpacity style={styles.replaceButton} onPress={onReplacePhoto} accessibilityRole="button">
          <Ionicons
            name={source === 'camera' ? 'camera-outline' : 'images-outline'}
            size={18}
            color={Colors.primaryDark}
          />
          <Text style={styles.replaceText}>{source === 'camera' ? 'Retake' : 'Choose another'}</Text>
        </TouchableOpacity>

        <View style={styles.hintCard}>
          <View style={styles.hintHeader}>
            <Ionicons name="bulb-outline" size={22} color={Colors.primaryDark} />
            <Text style={styles.hintTitle}>Add a hint</Text>
            <Text style={styles.optional}>Optional</Text>
          </View>
          <Text style={styles.hintDescription}>
            A few words can make the estimate much more accurate: what it is, the portion size, or
            hidden ingredients like oil or sauce.
          </Text>
          <TextInput
            style={styles.input}
            value={hint}
            onChangeText={onHintChange}
            onFocus={() => {
              hintFocused.current = true;
            }}
            onBlur={() => {
              hintFocused.current = false;
            }}
            placeholder="e.g., homemade lasagna, about 300 g"
            placeholderTextColor={Colors.textTertiary}
            accessibilityLabel="Hint"
            multiline
            textAlignVertical="top"
          />
        </View>
      </KeyboardAwareScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  content: {
    padding: 20,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
  },
  title: {
    flex: 1,
    fontSize: 20,
    fontWeight: '700',
    color: '#1a1a1a',
    textAlign: 'center',
  },
  headerSpacer: {
    width: 24,
  },
  photo: {
    width: '100%',
    height: 240,
    borderRadius: 12,
    backgroundColor: Colors.borderLight,
  },
  replaceButton: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'center',
    gap: 6,
    padding: 12,
  },
  replaceText: {
    fontSize: 15,
    fontWeight: '600',
    color: Colors.primaryDark,
  },
  hintCard: {
    backgroundColor: Colors.activeBackground,
    borderWidth: 2,
    borderColor: Colors.activeBorder,
    borderRadius: 12,
    padding: 16,
  },
  hintHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  hintTitle: {
    flex: 1,
    fontSize: 18,
    fontWeight: '700',
    color: '#1a1a1a',
  },
  optional: {
    fontSize: 13,
    color: Colors.textSecondary,
  },
  hintDescription: {
    fontSize: 14,
    color: Colors.textSecondary,
    marginTop: 6,
    marginBottom: 12,
  },
  input: {
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.inputBorder,
    borderRadius: 8,
    padding: 12,
    fontSize: 16,
    color: Colors.inputText,
    minHeight: 80,
  },
  footer: {
    paddingHorizontal: 20,
    paddingVertical: 12,
    backgroundColor: Colors.background,
  },
  analyzeButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#4CAF50',
    borderRadius: 12,
    paddingVertical: 16,
  },
  analyzeText: {
    fontSize: 17,
    fontWeight: '700',
    color: Colors.textInverse,
  },
});
