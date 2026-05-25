'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/ui/use-toast';
import { Clock, CheckCircle2, XCircle } from 'lucide-react'; // Install lucide-react if you haven't

export default function CheckoutPage({ params }: { params: { id: string } }) {
  const router = useRouter();
  const { toast } = useToast();
  
  const [timeLeft, setTimeLeft] = useState<number | null>(null);
  const [status, setStatus] = useState<'pending' | 'confirmed' | 'released' | 'expired'>('pending');
  const [loading, setLoading] = useState(false);

  // MOCK DATA: In reality, you fetch the reservation details by params.id on mount
  // to get the exact `expires_at` timestamp.
  useEffect(() => {
    const mockExpiresAt = new Date(Date.now() + 10 * 60000).getTime(); // 10 mins from now
    
    const interval = setInterval(() => {
      if (status !== 'pending') {
        clearInterval(interval);
        return;
      }

      const now = new Date().getTime();
      const difference = mockExpiresAt - now;

      if (difference <= 0) {
        clearInterval(interval);
        setTimeLeft(0);
        setStatus('expired');
        toast({
          title: "Reservation Expired",
          description: "Your 10-minute hold has ended. The item is back in stock.",
          variant: "destructive",
        });
      } else {
        setTimeLeft(difference);
      }
    }, 1000);

    return () => clearInterval(interval);
  }, [status, toast]);

  const handleAction = async (action: 'confirm' | 'release') => {
    setLoading(true);
    try {
      const response = await fetch(`/api/reservations/${params.id}/${action}`, {
        method: 'POST',
      });
      const data = await response.json();

      if (!response.ok) {
        if (response.status === 410) setStatus('expired');
        toast({
          title: "Action Failed",
          description: data.error,
          variant: "destructive",
        });
        return;
      }

      setStatus(action === 'confirm' ? 'confirmed' : 'released');
      toast({
        title: action === 'confirm' ? "Order Confirmed!" : "Reservation Cancelled",
        description: action === 'confirm' ? "Your payment was successful." : "The item has been returned to the shelf.",
      });

    } catch (error) {
      toast({ title: "Error", description: "Something went wrong." });
    } finally {
      setLoading(false);
    }
  };

  // Format the MS into MM:SS
  const minutes = timeLeft ? Math.floor((timeLeft % (1000 * 60 * 60)) / (1000 * 60)) : 0;
  const seconds = timeLeft ? Math.floor((timeLeft % (1000 * 60)) / 1000) : 0;

  return (
    <div className="min-h-screen flex items-center justify-center bg-zinc-50 px-4">
      <Card className="w-full max-w-md shadow-lg border-zinc-200">
        <CardHeader className="text-center pb-2">
          <CardTitle className="text-2xl font-bold">Checkout</CardTitle>
        </CardHeader>
        
        <CardContent className="flex flex-col items-center py-6">
          {status === 'pending' && (
            <>
              <Clock className="w-12 h-12 text-blue-500 mb-4 animate-pulse" />
              <p className="text-sm text-muted-foreground mb-2">Your item is reserved for</p>
              <div className="text-5xl font-mono font-bold tracking-tighter text-zinc-900">
                {String(minutes).padStart(2, '0')}:{String(seconds).padStart(2, '0')}
              </div>
            </>
          )}

          {status === 'confirmed' && (
            <div className="flex flex-col items-center text-green-600">
              <CheckCircle2 className="w-16 h-16 mb-4" />
              <h2 className="text-2xl font-bold">Success!</h2>
              <p className="text-zinc-600 mt-2 text-center">Your order is secured and processing.</p>
            </div>
          )}

          {(status === 'expired' || status === 'released') && (
            <div className="flex flex-col items-center text-zinc-500">
              <XCircle className="w-16 h-16 mb-4" />
              <h2 className="text-2xl font-bold text-zinc-800">
                {status === 'expired' ? 'Time Expired' : 'Cancelled'}
              </h2>
              <p className="text-center mt-2">
                This reservation is no longer valid.
              </p>
            </div>
          )}
        </CardContent>

        {status === 'pending' && (
          <CardFooter className="flex flex-col gap-3 pt-4">
            <Button 
              className="w-full text-lg h-12 bg-zinc-900 hover:bg-zinc-800" 
              onClick={() => handleAction('confirm')}
              disabled={loading}
            >
              {loading ? 'Processing...' : 'Confirm Purchase'}
            </Button>
            <Button 
              variant="ghost" 
              className="w-full"
              onClick={() => handleAction('release')}
              disabled={loading}
            >
              Cancel
            </Button>
          </CardFooter>
        )}
        
        {status !== 'pending' && (
          <CardFooter>
            <Button className="w-full" variant="outline" onClick={() => router.push('/')}>
              Return to Catalog
            </Button>
          </CardFooter>
        )}
      </Card>
    </div>
  );
}