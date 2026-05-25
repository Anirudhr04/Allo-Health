'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { v4 as uuidv4 } from 'uuid';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { toast } from 'sonner';

// In a real app, you'd fetch these from the GET /api/products and GET /api/warehouses endpoints
// For this UI build, let's assume we have a unified type
type InventoryItem = {
  productId: string;
  warehouseId: string;
  productName: string;
  warehouseName: string;
  price: number;
  availableStock: number;
};

export default function CatalogPage() {
  const router = useRouter();
  const [items, setItems] = useState<InventoryItem[]>([]);
  const [loadingId, setLoadingId] = useState<string | null>(null);

  // Note: You'll need to create a quick GET /api/inventory route to feed this, 
  // or fetch products and warehouses and merge them on the client.
useEffect(() => {
    const fetchInventory = async () => {
      try {
        const response = await fetch('/api/products');
        if (response.ok) {
          const data = await response.json();
          setItems(data);
        }
      } catch (error) {
        console.error("Failed to load inventory");
      }
    };

    fetchInventory();
  }, []);

  const handleReserve = async (productId: string, warehouseId: string) => {
    setLoadingId(productId);
    const idempotencyKey = uuidv4(); // Generate a unique key for this attempt

    try {
      const response = await fetch('/api/reservations', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': idempotencyKey,
        },
        body: JSON.stringify({ productId, warehouseId }),
      });

      const data = await response.json();

      if (!response.ok) {
        // 409 Conflict handled beautifully here
        toast.error("Reservation Failed", {
          description: data.error || "Item is out of stock or high traffic.",
        });
        return;
      }

      // 201 Created -> Push to the dynamic checkout route
      router.push(`/checkout/${data.id}`);

    } catch (error) {
      toast.error("Network Error", {
        description: "Please check your connection and try again.",
      });
    } finally {
      setLoadingId(null);
    }
  };

  return (
    <main className="container mx-auto py-12 px-4 max-w-5xl">
      <div className="mb-8">
        <h1 className="text-4xl font-bold tracking-tight">Allo Equipment Catalog</h1>
        <p className="text-muted-foreground mt-2">Real-time inventory mapping across fulfillment centers.</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {items.map((item) => {
          const isOutOfStock = item.availableStock <= 0;
          
          return (
            <Card key={`${item.productId}-${item.warehouseId}`} className="flex flex-col">
              <CardHeader>
                <div className="flex justify-between items-start">
                  <CardTitle>{item.productName}</CardTitle>
                  <Badge variant={isOutOfStock ? "destructive" : "secondary"}>
                    {isOutOfStock ? 'Out of Stock' : `${item.availableStock} Available`}
                  </Badge>
                </div>
                <CardDescription>{item.warehouseName}</CardDescription>
              </CardHeader>
              <CardContent className="flex-grow">
                <p className="text-2xl font-semibold">${item.price}</p>
              </CardContent>
              <CardFooter>
                <Button 
                  className="w-full" 
                  disabled={isOutOfStock || loadingId === item.productId}
                  onClick={() => handleReserve(item.productId, item.warehouseId)}
                >
                  {loadingId === item.productId ? 'Reserving...' : 'Reserve Now'}
                </Button>
              </CardFooter>
            </Card>
          );
        })}
      </div>
    </main>
  );
}