import sys; from PIL import Image
o,w,c,*n=sys.argv[1:]; w=int(w); c=int(c); I=[Image.open(f'shots/{k}.png').convert('RGB') for k in n]; h=I[0].height*w//I[0].width
S=Image.new('RGB',(w*c,h*-(-len(n)//c)))
for i,im in enumerate(I): S.paste(im.resize((w,h),3),(i%c*w,i//c*h))
S.save(o)
