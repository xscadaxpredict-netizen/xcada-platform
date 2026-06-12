import { AfterViewInit, Component, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { AuthService } from '../_services/auth.service';
import lottie from 'lottie-web';

@Component({
  selector: 'app-landing',
  templateUrl: './landing.component.html',
  styleUrls: ['./landing.component.css']
})
export class LandingComponent implements OnInit, AfterViewInit {

  constructor(private authService: AuthService, private router: Router) {}

  ngOnInit(): void {
    if (this.authService.getUser()) {
      this.router.navigate(['/viewList']);
    }
  }

  ngAfterViewInit(): void {
    if (this.authService.getUser()) {
      return;
    }
    lottie.loadAnimation({
      container: document.getElementById('lottie-animation')!,
      renderer: 'svg',
      loop: true,
      autoplay: true,
      path: 'assets/lottie/animation.json'
    });
  }
}
