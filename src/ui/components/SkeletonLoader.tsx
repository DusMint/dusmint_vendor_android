import React, { useEffect, useRef } from 'react';
import { View, StyleSheet, Animated, ViewStyle } from 'react-native';

interface SkeletonBoxProps {
  width?: number | `${number}%`;
  height: number;
  borderRadius?: number;
  style?: ViewStyle;
}

export const SkeletonBox: React.FC<SkeletonBoxProps> = ({
  width = '100%',
  height,
  borderRadius = 8,
  style,
}) => {
  const pulseAnim = useRef(new Animated.Value(0.45)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: 0.9,
          duration: 650,
          useNativeDriver: true,
        }),
        Animated.timing(pulseAnim, {
          toValue: 0.45,
          duration: 650,
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [pulseAnim]);

  return (
    <Animated.View
      style={[
        {
          width,
          height,
          borderRadius,
          backgroundColor: '#E2E8F0',
          opacity: pulseAnim,
        },
        style,
      ]}
    />
  );
};

/** Skeleton for VendorOrdersScreen (Today's Income card + 2 order cards) */
export const VendorOrdersSkeleton: React.FC = () => (
  <View>
    {/* Income Context Card */}
    <View style={styles.card}>
      <View style={styles.rowBetween}>
        <View>
          <SkeletonBox width={96} height={11} borderRadius={5} />
          <SkeletonBox width={80} height={30} borderRadius={8} style={{ marginTop: 8 }} />
        </View>
        <View style={{ alignItems: 'flex-end' }}>
          <SkeletonBox width={54} height={12} borderRadius={5} />
          <SkeletonBox width={56} height={30} borderRadius={15} style={{ marginTop: 8 }} />
        </View>
      </View>
      <View style={styles.divider} />
      <View style={styles.rowBetween}>
        <SkeletonBox width="42%" height={14} borderRadius={6} />
        <SkeletonBox width="36%" height={14} borderRadius={6} />
      </View>
    </View>

    {/* Order Cards */}
    {[0, 1].map((idx) => (
      <View key={idx} style={[styles.card, { marginTop: 14 }]}>
        <View style={styles.rowBetween}>
          <View>
            <SkeletonBox width={110} height={16} borderRadius={6} />
            <SkeletonBox width={140} height={12} borderRadius={5} style={{ marginTop: 6 }} />
          </View>
          <SkeletonBox width={68} height={24} borderRadius={12} />
        </View>
        <View style={styles.divider} />
        <SkeletonBox width="78%" height={13} borderRadius={5} />
        <SkeletonBox width="56%" height={13} borderRadius={5} style={{ marginTop: 8 }} />
        <View style={[styles.rowBetween, { marginTop: 14, gap: 10 }]}>
          <SkeletonBox width="48%" height={42} borderRadius={12} />
          <SkeletonBox width="48%" height={42} borderRadius={12} />
        </View>
      </View>
    ))}
  </View>
);

/** Skeleton for VendorStockScreen (3 inventory item cards) */
export const VendorStockSkeleton: React.FC = () => (
  <View style={{ gap: 12 }}>
    {[0, 1, 2].map((idx) => (
      <View key={idx} style={styles.card}>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <SkeletonBox width={56} height={56} borderRadius={12} />
          <View style={{ flex: 1, marginLeft: 12 }}>
            <SkeletonBox width="70%" height={15} borderRadius={6} />
            <SkeletonBox width="45%" height={12} borderRadius={5} style={{ marginTop: 6 }} />
            <SkeletonBox width="32%" height={14} borderRadius={5} style={{ marginTop: 6 }} />
          </View>
          <SkeletonBox width={54} height={26} borderRadius={8} />
        </View>
        <View style={styles.divider} />
        <View style={[styles.rowBetween, { gap: 12 }]}>
          <SkeletonBox width="47%" height={42} borderRadius={10} />
          <SkeletonBox width="47%" height={42} borderRadius={10} />
        </View>
      </View>
    ))}
  </View>
);

/** Skeleton for VendorEarningsScreen (Hero card + 2 metric cards + settlement rows) */
export const VendorEarningsSkeleton: React.FC = () => (
  <View>
    <View style={[styles.card, { alignItems: 'center', paddingVertical: 22 }]}>
      <SkeletonBox width={110} height={11} borderRadius={5} />
      <SkeletonBox width={130} height={34} borderRadius={8} style={{ marginTop: 10 }} />
    </View>

    <View style={[styles.rowBetween, { marginTop: 14, gap: 12 }]}>
      <View style={[styles.card, { flex: 1 }]}>
        <SkeletonBox width={34} height={34} borderRadius={10} />
        <SkeletonBox width="70%" height={12} borderRadius={5} style={{ marginTop: 12 }} />
        <SkeletonBox width="45%" height={22} borderRadius={6} style={{ marginTop: 8 }} />
      </View>
      <View style={[styles.card, { flex: 1 }]}>
        <SkeletonBox width={34} height={34} borderRadius={10} />
        <SkeletonBox width="75%" height={12} borderRadius={5} style={{ marginTop: 12 }} />
        <SkeletonBox width="50%" height={22} borderRadius={6} style={{ marginTop: 8 }} />
      </View>
    </View>

    <View style={[styles.card, { marginTop: 14 }]}>
      <SkeletonBox width={140} height={14} borderRadius={6} style={{ marginBottom: 14 }} />
      {[0, 1, 2].map((idx) => (
        <View
          key={idx}
          style={[
            styles.rowBetween,
            { paddingVertical: 10 },
            idx > 0 && { borderTopWidth: 1, borderTopColor: '#F1F5F9' },
          ]}
        >
          <View>
            <SkeletonBox width={90} height={13} borderRadius={5} />
            <SkeletonBox width={130} height={11} borderRadius={5} style={{ marginTop: 5 }} />
          </View>
          <SkeletonBox width={56} height={16} borderRadius={5} />
        </View>
      ))}
    </View>
  </View>
);

/** Skeleton for VendorProfileHeader while profile is hydrating */
export const VendorProfileHeaderSkeleton: React.FC = () => (
  <View style={[styles.card, { marginHorizontal: 16, marginTop: 12, marginBottom: 14 }]}>
    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
      <SkeletonBox width={56} height={56} borderRadius={28} />
      <View style={{ flex: 1, marginLeft: 12 }}>
        <SkeletonBox width="62%" height={17} borderRadius={6} />
        <SkeletonBox width="45%" height={12} borderRadius={5} style={{ marginTop: 7 }} />
        <SkeletonBox width="75%" height={11} borderRadius={5} style={{ marginTop: 6 }} />
      </View>
    </View>
  </View>
);

/** Skeleton for AddMasterCatalogueModal list */
export const CatalogueListSkeleton: React.FC = () => (
  <View style={{ padding: 16, gap: 12 }}>
    {[0, 1, 2, 3].map((idx) => (
      <View key={idx} style={styles.card}>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <SkeletonBox width={48} height={48} borderRadius={10} />
          <View style={{ flex: 1, marginLeft: 12 }}>
            <SkeletonBox width="65%" height={14} borderRadius={6} />
            <SkeletonBox width="40%" height={12} borderRadius={5} style={{ marginTop: 6 }} />
          </View>
          <SkeletonBox width={68} height={32} borderRadius={10} />
        </View>
      </View>
    ))}
  </View>
);

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 16,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  divider: {
    height: 1,
    backgroundColor: '#F1F5F9',
    marginVertical: 12,
  },
});
